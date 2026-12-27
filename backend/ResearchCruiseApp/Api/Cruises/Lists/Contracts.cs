using System.Globalization;
using System.Linq.Expressions;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Infrastructure.Identity.Contracts;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using DomainCruise = ResearchCruiseApp.Domain.Entities.Cruise;

namespace ResearchCruiseApp.Api.Cruises;

public sealed record CruiseResponse(
    Guid Id,
    string Number,
    string StartDate,
    string EndDate,
    PersonResponse MainManager,
    PersonResponse DeputyManager,
    List<ApplicationSummaryResponse> Applications,
    CruiseStatus Status,
    string? Title,
    bool ShipUnavailable,
    string Revision
)
{
    internal static Expression<Func<DomainCruise, CruiseRow>> BuildProjection(
        ApplicationVisibilityScope scope
    )
    {
        var currentUserId = scope.CurrentUserId;
        var canViewAny = scope.CanViewAny;
        var canViewOthers = scope.CanViewOthers;

        return cruise => new CruiseRow
        {
            Id = cruise.Id,
            Number = cruise.Number,
            StartDate = cruise.StartDate,
            EndDate = cruise.EndDate,
            MainCruiseManagerId = cruise.MainCruiseManagerId,
            MainDeputyManagerId = cruise.MainDeputyManagerId,
            Status = cruise.Status,
            Title = cruise.Title,
            ShipUnavailable = cruise.ShipUnavailable,
            RowVersion = cruise.RowVersion,
            Applications = cruise
                .CruiseApplications.Where(application =>
                    canViewAny
                    && (
                        (canViewOthers && application.Status != CruiseApplicationStatus.Draft)
                        || (
                            application.FormA != null
                            && (
                                application.FormA.CruiseManagerId == currentUserId
                                || application.FormA.DeputyManagerId == currentUserId
                            )
                        )
                    )
                )
                .Select(application => new CruiseApplicationRow
                {
                    Id = application.Id,
                    HasFormA = application.FormA != null,
                    CruiseManagerId =
                        application.FormA != null ? application.FormA.CruiseManagerId : (Guid?)null,
                    DeputyManagerId =
                        application.FormA != null ? application.FormA.DeputyManagerId : (Guid?)null,
                    Number = application.Number,
                    UgUnitsPoints =
                        application.FormA != null ? application.FormA.UgUnitsPoints : null,
                    ResearchTaskPoints =
                        application.FormA != null
                            ? application.FormA.FormAResearchTasks.Sum(task => (long)task.Points)
                            : 0L,
                    ContractsPoints =
                        application.FormA != null
                            ? application.FormA.FormAContracts.Sum(contract =>
                                (long)contract.Points
                            )
                            : 0L,
                    PublicationsPoints =
                        application.FormA != null
                            ? application.FormA.FormAPublications.Sum(publication =>
                                (long)publication.Points
                            )
                            : 0L,
                    SpubTasksPoints =
                        application.FormA != null
                            ? application.FormA.FormASpubTasks.Sum(task => (long)task.Points)
                            : 0L,
                })
                .ToList(),
        };
    }

    internal static CruiseResponse From(
        CruiseRow cruise,
        IReadOnlyDictionary<Guid, CruiseManagerOptionDto> managers
    )
    {
        var applications = cruise
            .Applications.Select(application =>
            {
                var points = application.HasFormA
                    ? application.ResearchTaskPoints
                        + application.ContractsPoints
                        + int.Parse(application.UgUnitsPoints!, CultureInfo.InvariantCulture)
                        + application.PublicationsPoints
                        + application.SpubTasksPoints
                    : 0;

                return new ApplicationSummaryResponse(
                    application.Id,
                    application.CruiseManagerId ?? Guid.Empty,
                    application.DeputyManagerId ?? Guid.Empty,
                    application.Number.ToString(CultureInfo.InvariantCulture),
                    points.ToString(CultureInfo.InvariantCulture)
                );
            })
            .ToList();
        var manager = managers.GetValueOrDefault(cruise.MainCruiseManagerId);
        var deputy = managers.GetValueOrDefault(cruise.MainDeputyManagerId);

        return new CruiseResponse(
            cruise.Id,
            cruise.Number,
            cruise.StartDate,
            cruise.EndDate,
            new PersonResponse(
                cruise.MainCruiseManagerId,
                manager?.FirstName ?? string.Empty,
                manager?.LastName ?? string.Empty
            ),
            new PersonResponse(
                cruise.MainDeputyManagerId,
                deputy?.FirstName ?? string.Empty,
                deputy?.LastName ?? string.Empty
            ),
            applications,
            cruise.Status,
            cruise.Title,
            cruise.ShipUnavailable,
            cruise.RowVersion.ToRevision()
        );
    }

    internal static Task<Dictionary<Guid, CruiseManagerOptionDto>> LoadManagers(
        IEnumerable<CruiseRow> cruises,
        IdentityService identityService,
        CancellationToken cancellationToken
    ) =>
        identityService.GetCruiseManagerOptionsByIds(
            cruises.SelectMany(cruise =>
                new[] { cruise.MainCruiseManagerId, cruise.MainDeputyManagerId }
            ),
            cancellationToken
        );
}

internal sealed class CruiseRow
{
    public Guid Id { get; init; }
    public string Number { get; init; } = string.Empty;
    public string StartDate { get; init; } = string.Empty;
    public string EndDate { get; init; } = string.Empty;
    public Guid MainCruiseManagerId { get; init; }
    public Guid MainDeputyManagerId { get; init; }
    public CruiseStatus Status { get; init; }
    public string? Title { get; init; }
    public bool ShipUnavailable { get; init; }
    public byte[] RowVersion { get; init; } = [];
    public List<CruiseApplicationRow> Applications { get; init; } = [];
}

internal sealed class CruiseApplicationRow
{
    public Guid Id { get; init; }
    public bool HasFormA { get; init; }
    public Guid? CruiseManagerId { get; init; }
    public Guid? DeputyManagerId { get; init; }
    public int Number { get; init; }
    public string? UgUnitsPoints { get; init; }
    public long ResearchTaskPoints { get; init; }
    public long ContractsPoints { get; init; }
    public long PublicationsPoints { get; init; }
    public long SpubTasksPoints { get; init; }
}

public sealed record PersonResponse(Guid Id, string FirstName, string LastName);

public sealed record ApplicationSummaryResponse(
    Guid Id,
    Guid CruiseManagerId,
    Guid DeputyManagerId,
    string Number,
    string Points
);
