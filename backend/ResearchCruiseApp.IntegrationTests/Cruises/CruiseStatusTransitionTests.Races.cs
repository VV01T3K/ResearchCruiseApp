using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Api;
using ResearchCruiseApp.IntegrationTests.Infrastructure;

namespace ResearchCruiseApp.IntegrationTests.Cruises;

public sealed partial class CruiseStatusTransitionTests
{
    private const string ConcurrentChange = Revisions.StaleMessage;

    [Fact]
    public async Task UndoCompletion_WhileFormCIsSubmitted_IsRejectedAndKeepsTheReport()
    {
        var ct = TestContext.Current.CancellationToken;
        var gate = new SaveChangesGate();
        await using var app = new TestApplication(fixture.ConnectionString, interceptor: gate);
        var office = await Office(app);
        var application = await Accepted(app, "manager@example.invalid");
        var cruiseId = await PostCruise(app, office, "Race", application.Id);
        Assert.Equal(HttpStatusCode.NoContent, await Confirm(office, cruiseId));
        await SubmitFormB(app, application);
        Assert.Equal(HttpStatusCode.NoContent, await Complete(office, cruiseId));
        using var manager = await TestApplications.Login(app, application.OwnerEmail);

        gate.Hold(db => SavesStatus(db, application.Id, CruiseApplicationStatus.Reported));
        var (formC, undo) = await gate.Race(
            fixture.ConnectionString,
            SendFormC(manager, application),
            () => RevertResponse(office, cruiseId),
            ct
        );

        using (formC)
            Assert.Equal(HttpStatusCode.OK, formC.StatusCode);
        await AssertConflict(undo);
        await AssertCruise(app, cruiseId, CruiseStatus.Ended);
        await AssertApplication(
            app,
            application.Id,
            CruiseApplicationStatus.Reported,
            cruiseId,
            formB: true,
            formC: true,
            points: 200
        );
        await AssertRejected(await RevertResponse(office, cruiseId), ReportedBlocksRevert);
    }

    [Fact]
    public async Task RemoveFromConfirmedCruise_WhileFormBIsSubmitted_IsRejectedAndKeepsIt()
    {
        var gate = new SaveChangesGate();
        await using var app = new TestApplication(fixture.ConnectionString, interceptor: gate);
        var office = await Office(app);
        var application = await Accepted(app, "manager@example.invalid");
        var cruiseId = await PostCruise(app, office, "Race", application.Id);
        Assert.Equal(HttpStatusCode.NoContent, await Confirm(office, cruiseId));
        using var manager = await TestApplications.Login(app, application.OwnerEmail);

        gate.Hold(db => SavesStatus(db, application.Id, CruiseApplicationStatus.FormBFilled));
        var (formB, removal) = await gate.Race(
            fixture.ConnectionString,
            SendFormB(manager, application),
            () => PatchResponse(office, cruiseId, []),
            TestContext.Current.CancellationToken
        );

        using (formB)
            Assert.Equal(HttpStatusCode.OK, formB.StatusCode);
        await AssertConflict(removal);
        await AssertApplication(
            app,
            application.Id,
            CruiseApplicationStatus.FormBFilled,
            cruiseId,
            formB: true
        );
        Assert.Equal(HttpStatusCode.OK, await Patch(office, cruiseId, []));
        await AssertApplication(
            app,
            application.Id,
            CruiseApplicationStatus.Accepted,
            null,
            formB: true
        );
    }

    [Fact]
    public async Task OpposingOfficeDecisions_WhenTheyOverlap_RejectTheSecondQuietly()
    {
        var gate = new SaveChangesGate();
        await using var app = new TestApplication(fixture.ConnectionString, interceptor: gate);
        var office = await Office(app);
        var (id, _) = await TestApplications.Create(
            app,
            CruiseApplicationStatus.AcceptedBySupervisor
        );
        var revision = await FormRequests.ApplicationRevision(office, id);
        Task<HttpResponseMessage> Decide(bool accept) =>
            office.PutAsJsonAsync(
                $"/applications/{id}/decision",
                new { Accept = accept, Revision = revision }
            );

        gate.Hold(db => SavesStatus(db, id, CruiseApplicationStatus.Accepted));
        var (accepted, rejected) = await gate.Race(
            fixture.ConnectionString,
            Decide(true),
            () => Decide(false),
            TestContext.Current.CancellationToken
        );

        using (accepted)
            Assert.Equal(HttpStatusCode.NoContent, accepted.StatusCode);
        await AssertConflict(rejected);
    }

    [Fact]
    public async Task OfficeDecision_FromAStaleTab_IsRejectedButACurrentRejectionStillApplies()
    {
        var ct = TestContext.Current.CancellationToken;
        await using var app = new TestApplication(fixture.ConnectionString);
        var office = await Office(app);
        var (id, _) = await TestApplications.Create(
            app,
            CruiseApplicationStatus.AcceptedBySupervisor
        );
        var route = $"/applications/{id}/decision";
        var stale = await FormRequests.ApplicationRevision(office, id);

        using var accepted = await office.PutAsJsonAsync(
            route,
            new { Accept = true, Revision = stale },
            ct
        );
        Assert.Equal(HttpStatusCode.NoContent, accepted.StatusCode);
        await AssertConflict(
            await office.PutAsJsonAsync(route, new { Accept = false, Revision = stale }, ct)
        );
        await AssertApplication(app, id, CruiseApplicationStatus.Accepted, null);

        using var rejected = await office.PutAsJsonAsync(
            route,
            new { Accept = false, Revision = await FormRequests.ApplicationRevision(office, id) },
            ct
        );
        Assert.Equal(HttpStatusCode.NoContent, rejected.StatusCode);
        await AssertApplication(app, id, CruiseApplicationStatus.Denied, null);
    }

    [Fact]
    public async Task ReusedConnection_AfterAnAcceptedOrRefusedSave_ReadsAsReadCommitted()
    {
        var singleConnection = new SqlConnectionStringBuilder(fixture.ConnectionString)
        {
            MaxPoolSize = 1,
        }.ConnectionString;
        await using var app = new TestApplication(singleConnection);
        var office = await Office(app);

        var cruiseId = await PostCruise(app, office, "Saved");
        await AssertReadCommitted(app);

        Assert.Equal(HttpStatusCode.BadRequest, await Revert(office, cruiseId));
        await AssertReadCommitted(app);
    }

    private static Task AssertReadCommitted(TestApplication app) =>
        app.InDatabase(async db =>
            Assert.Equal(
                2,
                await db
                    .Database.SqlQuery<short>(
                        $"SELECT transaction_isolation_level AS Value FROM sys.dm_exec_sessions WHERE session_id = @@SPID"
                    )
                    .SingleAsync(TestContext.Current.CancellationToken)
            )
        );

    private static bool SavesStatus(
        DbContext db,
        Guid applicationId,
        CruiseApplicationStatus status
    ) =>
        db
            .ChangeTracker.Entries<CruiseApplication>()
            .Any(entry =>
                entry.Entity.Id == applicationId
                && entry.Entity.Status == status
                && entry.Property(row => row.Status).IsModified
            );

    private static async Task AssertConflict(HttpResponseMessage response)
    {
        using (response)
        {
            Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
            var problem = await response.Content.ReadFromJsonAsync<JsonElement>(
                TestContext.Current.CancellationToken
            );
            Assert.Equal(ConcurrentChange, problem.GetProperty("detail").GetString());
        }
    }
}
