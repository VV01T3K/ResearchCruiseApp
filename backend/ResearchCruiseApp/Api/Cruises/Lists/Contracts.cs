using System.Globalization;
using System.Linq.Expressions;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Identity.Contracts;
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
        Expression<Func<CruiseApplication, bool>> isVisible
    ) =>
        cruise => new CruiseRow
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
                .CruiseApplications.AsQueryable()
                .Where(isVisible)
                .Select(application => new CruiseApplicationRow
                {
                    Id = application.Id,
                    CruiseManagerId = (Guid?)application.FormA!.CruiseManagerId,
                    DeputyManagerId = (Guid?)application.FormA!.DeputyManagerId,
                    Number = application.Number,
                    UgUnitsPoints = application.FormA!.UgUnitsPoints,
                    OtherPoints =
                        application.FormA!.FormAResearchTasks.Sum(task => (long)task.Points)
                        + application.FormA!.FormAContracts.Sum(contract => (long)contract.Points)
                        + application.FormA!.FormAPublications.Sum(publication =>
                            (long)publication.Points
                        )
                        + application.FormA!.FormASpubTasks.Sum(task => (long)task.Points),
                })
                .ToList(),
        };

    internal static CruiseResponse From(
        CruiseRow cruise,
        IReadOnlyDictionary<Guid, CruiseManagerOptionDto> managers
    )
    {
        var applications = cruise
            .Applications.Select(application => new ApplicationSummaryResponse(
                application.Id,
                application.CruiseManagerId ?? Guid.Empty,
                application.DeputyManagerId ?? Guid.Empty,
                application.Number.ToString(CultureInfo.InvariantCulture),
                ApplicationScoringService
                    .GetPointsSum(application.UgUnitsPoints, application.OtherPoints)
                    .ToString(CultureInfo.InvariantCulture)
            ))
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
    public Guid? CruiseManagerId { get; init; }
    public Guid? DeputyManagerId { get; init; }
    public int Number { get; init; }
    public string? UgUnitsPoints { get; init; }
    public long OtherPoints { get; init; }
}

public sealed record PersonResponse(Guid Id, string FirstName, string LastName);

public sealed record ApplicationSummaryResponse(
    Guid Id,
    Guid CruiseManagerId,
    Guid DeputyManagerId,
    string Number,
    string Points
);
