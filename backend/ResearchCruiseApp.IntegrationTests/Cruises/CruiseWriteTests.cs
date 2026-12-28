using System.Data.Common;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using ResearchCruiseApp.Api.Cruises;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Api;
using ResearchCruiseApp.IntegrationTests.Infrastructure;

namespace ResearchCruiseApp.IntegrationTests.Cruises;

[Collection(SqlTestCollectionDefinition.Name)]
public sealed class CruiseWriteTests(SqlFixture fixture) : IAsyncLifetime
{
    public async ValueTask InitializeAsync() => await fixture.ResetAsync();

    public async ValueTask DisposeAsync() => await fixture.ResetAsync();

    [Theory]
    [InlineData("anonymous", HttpStatusCode.Unauthorized)]
    [InlineData(RoleName.Guest, HttpStatusCode.Forbidden)]
    [InlineData(RoleName.CruiseManager, HttpStatusCode.Forbidden)]
    [InlineData(RoleName.ShipCrew, HttpStatusCode.Forbidden)]
    public async Task MutateCruise_WhenActorHasNoOfficeRole_DeniesAllOperationsWithoutChanges(
        string role,
        HttpStatusCode expected
    )
    {
        var ct = TestContext.Current.CancellationToken;
        await using var app = new TestApplication(fixture.ConnectionString);
        var id = await CreateCruise(app);
        using var client =
            role == "anonymous"
                ? app.CreateApiClient()
                : await TestApplications.Login(
                    app,
                    (await TestUsers.Create(app, "actor@example.invalid", role)).Email!
                );
        var route = $"/cruises/{id}";
        using var created = await client.PostAsJsonAsync(
            "/cruises",
            new CreateRequest(
                "2030-07-01",
                "2030-07-02",
                Guid.Empty,
                Guid.Empty,
                [],
                "Denied",
                false
            ),
            ct
        );
        Assert.Equal(expected, created.StatusCode);
        await AssertUnchanged(app, id);
        using var updated = await client.PatchAsJsonAsync(
            route,
            new UpdateRequest(
                "2030-07-01",
                "2030-07-02",
                Guid.Empty,
                Guid.Empty,
                [],
                "Denied",
                false,
                null
            ),
            ct
        );
        Assert.Equal(expected, updated.StatusCode);
        await AssertUnchanged(app, id);
        using var confirmed = await client.PutAsync(route + "/confirmation", null, ct);
        Assert.Equal(expected, confirmed.StatusCode);
        await AssertUnchanged(app, id);
        using var completed = await client.PutAsync(route + "/completion", null, ct);
        Assert.Equal(expected, completed.StatusCode);
        await AssertUnchanged(app, id);
        using var reverted = await client.DeleteAsync(route + "/confirmation", ct);
        Assert.Equal(expected, reverted.StatusCode);
        await AssertUnchanged(app, id);
        using var deleted = await client.DeleteAsync(route, ct);
        Assert.Equal(expected, deleted.StatusCode);
        await AssertUnchanged(app, id);
        Assert.Empty(app.Transport.Messages);
    }

    [Fact]
    public async Task UpdateCruise_WhenManagerDoesNotExist_PreservesDatesTitleAndAssignments()
    {
        var ct = TestContext.Current.CancellationToken;
        await using var app = new TestApplication(fixture.ConnectionString);
        var id = await CreateCruise(app);
        var office = await TestUsers.Create(app, "office@example.invalid", RoleName.Administrator);
        using var client = await TestApplications.Login(app, office.Email!);
        var route = $"/cruises/{id}";

        using var rejected = await client.PatchAsJsonAsync(
            route,
            new UpdateRequest(
                "2030-07-01",
                "2030-07-02",
                Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),
                Guid.Empty,
                [],
                "Changed",
                false,
                await FormRequests.CruiseRevision(client, id)
            ),
            ct
        );

        Assert.Equal(HttpStatusCode.NotFound, rejected.StatusCode);
        await AssertUnchanged(app, id);
        Assert.Empty(app.Transport.Messages);

        using var accepted = await client.PatchAsJsonAsync(
            route,
            new UpdateRequest(
                "2030-07-01",
                "2030-07-02",
                Guid.Empty,
                Guid.Empty,
                [],
                "Changed",
                false,
                await FormRequests.CruiseRevision(client, id)
            ),
            ct
        );
        Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);
        await app.InDatabase(async db =>
        {
            var cruise = Assert.Single(
                await db.Cruises.Include(row => row.CruiseApplications).ToListAsync(ct)
            );
            Assert.Equal(id, cruise.Id);
            Assert.Equal("Changed", cruise.Title);
            Assert.Equal("2030-07-01", cruise.StartDate);
            Assert.Equal("2030-07-02", cruise.EndDate);
            Assert.Empty(cruise.CruiseApplications);
            var application = await db
                .CruiseApplications.Include(row => row.Cruise)
                .SingleAsync(ct);
            Assert.Equal(CruiseApplicationStatus.Accepted, application.Status);
            Assert.Null(application.Cruise);
            Assert.Empty(await db.EmailOutboxMessages.ToListAsync(ct));
        });
    }

    [Fact]
    public async Task MutateCruise_WhenRevisionIsStaleOrMissing_RejectsWritesWithoutChanges()
    {
        var ct = TestContext.Current.CancellationToken;
        await using var app = new TestApplication(fixture.ConnectionString);
        var id = await CreateCruise(app);
        var office = await TestUsers.Create(app, "office@example.invalid", RoleName.Administrator);
        using var first = await TestApplications.Login(app, office.Email!);
        using var second = await TestApplications.Login(app, office.Email!);
        var route = $"/cruises/{id}";
        var applicationIds = new List<Guid>();
        await app.InDatabase(async db =>
            applicationIds = await db.CruiseApplications.Select(row => row.Id).ToListAsync(ct)
        );
        var read = await FormRequests.CruiseRevision(second, id);
        UpdateRequest Update(string title, string? revision) =>
            new(
                "2030-07-01",
                "2030-07-02",
                Guid.Empty,
                Guid.Empty,
                applicationIds,
                title,
                false,
                revision
            );

        using var saved = await first.PatchAsJsonAsync(route, Update("First", read), ct);
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var accepted = (await saved.Content.ReadFromJsonAsync<RevisionResponse>(ct))!.Revision;
        var snapshot = await FormRequests.Snapshot(app);
        foreach (var revision in new[] { read, null })
        {
            using var updated = await second.PatchAsJsonAsync(
                route,
                Update("Second", revision),
                ct
            );
            Assert.Equal(HttpStatusCode.Conflict, updated.StatusCode);
            var query = revision is null ? "" : $"?revision={Uri.EscapeDataString(revision)}";
            using var deleted = await second.DeleteAsync(route + query, ct);
            Assert.Equal(HttpStatusCode.Conflict, deleted.StatusCode);
            using var confirmed = await second.PutAsync($"{route}/confirmation{query}", null, ct);
            Assert.Equal(HttpStatusCode.Conflict, confirmed.StatusCode);
            using var completed = await second.PutAsync($"{route}/completion{query}", null, ct);
            Assert.Equal(HttpStatusCode.Conflict, completed.StatusCode);
            using var reverted = await second.DeleteAsync($"{route}/confirmation{query}", ct);
            Assert.Equal(HttpStatusCode.Conflict, reverted.StatusCode);
            Assert.Equal(snapshot, await FormRequests.Snapshot(app));
        }

        // Moving the application to another cruise changes this cruise's list too.
        using var created = await first.PostAsJsonAsync(
            "/cruises",
            new CreateRequest(
                "2030-08-01",
                "2030-08-02",
                Guid.Empty,
                Guid.Empty,
                applicationIds,
                "Other",
                false
            ),
            ct
        );
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        using var moved = await second.PatchAsJsonAsync(route, Update("Second", accepted), ct);
        Assert.Equal(HttpStatusCode.Conflict, moved.StatusCode);
        await app.InDatabase(async db =>
        {
            var cruise = await db
                .Cruises.Include(row => row.CruiseApplications)
                .SingleAsync(row => row.Id == id, ct);
            Assert.Equal("First", cruise.Title);
            Assert.Empty(cruise.CruiseApplications);
            Assert.Empty(await db.EmailOutboxMessages.ToListAsync(ct));
        });
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task GetCruise_WhenEditSavedBetweenSplitQueries_ReturnsEditedVersion(bool list)
    {
        var ct = TestContext.Current.CancellationToken;
        var pause = new ApplicationsQueryPause();
        await using var app = new TestApplication(fixture.ConnectionString, interceptor: pause);
        var id = await CreateCruise(app);
        await TestUsers.Create(app, "office@example.invalid", RoleName.Administrator);
        using var client = await TestApplications.Login(app, "office@example.invalid");
        var route = $"/cruises/{id}";
        var revision = await FormRequests.CruiseRevision(client, id);
        pause.Armed = true;
        var reading = client.GetFromJsonAsync<JsonNode>(list ? "/cruises" : route, ct);
        await pause.Reached.Task.WaitAsync(TimeSpan.FromSeconds(30), ct);
        using (
            var edited = await client.PatchAsJsonAsync(
                route,
                new UpdateRequest(
                    "2030-06-01",
                    "2030-06-02",
                    Guid.Empty,
                    Guid.Empty,
                    [],
                    "Edited",
                    false,
                    revision
                ),
                ct
            )
        )
            Assert.Equal(HttpStatusCode.OK, edited.StatusCode);
        pause.Released.TrySetResult();

        var read = (await reading)!;
        var cruise = list ? Assert.Single(read.AsArray())! : read;
        Assert.Equal("Edited", cruise["title"]!.GetValue<string>());
        Assert.Empty(cruise["applications"]!.AsArray());
    }

    [Fact]
    public async Task GetApplicationCruise_WhenRemovedFromCruiseBetweenQueries_ReturnsNotFound()
    {
        var ct = TestContext.Current.CancellationToken;
        // The first query finds the application, the second loads the cruise's applications.
        var pause = new ApplicationsQueryPause { Skip = 1 };
        await using var app = new TestApplication(fixture.ConnectionString, interceptor: pause);
        await CreateCruise(app);
        await TestUsers.Create(app, "office@example.invalid", RoleName.Administrator);
        using var client = await TestApplications.Login(app, "office@example.invalid");
        var applicationId = Guid.Empty;
        await app.InDatabase(async db =>
            applicationId = (await db.CruiseApplications.SingleAsync(ct)).Id
        );
        pause.Armed = true;
        var reading = client.GetAsync($"/applications/{applicationId}/cruise", ct);
        await pause.Reached.Task.WaitAsync(TimeSpan.FromSeconds(30), ct);
        await app.InDatabase(async db =>
        {
            var cruise = await db.Cruises.Include(row => row.CruiseApplications).SingleAsync(ct);
            cruise.Title = "Edited";
            cruise.CruiseApplications.Clear();
            await db.SaveChangesAsync(ct);
        });
        pause.Released.TrySetResult();

        using var response = await reading;
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    private static async Task<Guid> CreateCruise(TestApplication app)
    {
        var application = await TestApplications.Create(app, CruiseApplicationStatus.Accepted);
        var cruise = new Cruise
        {
            Number = "2030/1",
            StartDate = "2030-06-01",
            EndDate = "2030-06-02",
            Status = CruiseStatus.New,
            Title = "Original",
            CruiseApplications = [],
        };
        await app.InDatabase(async db =>
        {
            cruise.CruiseApplications.Add(
                await db.CruiseApplications.SingleAsync(
                    row => row.Id == application.Id,
                    TestContext.Current.CancellationToken
                )
            );
            db.Cruises.Add(cruise);
            await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        });
        return cruise.Id;
    }

    private static async Task AssertUnchanged(TestApplication app, Guid id)
    {
        var ct = TestContext.Current.CancellationToken;
        await app.InDatabase(async db =>
        {
            var cruise = Assert.Single(
                await db.Cruises.Include(row => row.CruiseApplications).ToListAsync(ct)
            );
            Assert.Equal(id, cruise.Id);
            Assert.Equal(CruiseStatus.New, cruise.Status);
            Assert.Equal("Original", cruise.Title);
            Assert.Equal("2030-06-01", cruise.StartDate);
            Assert.Equal("2030-06-02", cruise.EndDate);
            Assert.Equal(Guid.Empty, cruise.MainCruiseManagerId);
            Assert.Equal(Guid.Empty, cruise.MainDeputyManagerId);
            Assert.Equal(
                CruiseApplicationStatus.Accepted,
                Assert.Single(cruise.CruiseApplications).Status
            );
            Assert.Empty(await db.EmailOutboxMessages.ToListAsync(ct));
        });
    }

    // Holds a query for cruise applications until the edit commits.
    private sealed class ApplicationsQueryPause : DbCommandInterceptor
    {
        internal volatile bool Armed;
        internal int Skip;
        internal TaskCompletionSource Reached { get; } =
            new(TaskCreationOptions.RunContinuationsAsynchronously);
        internal TaskCompletionSource Released { get; } =
            new(TaskCreationOptions.RunContinuationsAsynchronously);

        public override async ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command,
            CommandEventData eventData,
            InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default
        )
        {
            if (
                Armed
                && command.CommandText.Contains("[CruiseApplications]", StringComparison.Ordinal)
                && Interlocked.Decrement(ref Skip) < 0
                && Reached.TrySetResult()
            )
                await Released.Task.WaitAsync(TimeSpan.FromSeconds(30), cancellationToken);
            return result;
        }
    }
}
