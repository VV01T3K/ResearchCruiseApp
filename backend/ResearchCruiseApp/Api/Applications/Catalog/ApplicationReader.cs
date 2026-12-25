using System.Collections.Concurrent;
using System.Globalization;
using System.Linq.Expressions;
using ResearchCruiseApp.Api;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Api.Cruises;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Identity.Contracts;

namespace ResearchCruiseApp.Api.Applications;

internal class ApplicationReader(
    ApplicationScoringService evaluator,
    IdentityService identityService,
    ContractReader contracts,
    ILogger<ApplicationReader> logger
)
{
    private static readonly ConcurrentDictionary<Guid, byte> ReportedApplications = new();

    private static readonly string[] StoredCruiseDateFormats =
    [
        "yyyy-MM-ddTHH:mm:ss.FFFFFFFK",
        "yyyy-MM-dd HH:mm:ss.FFFFFFF",
        "yyyy-MM-dd",
    ];

#pragma warning disable CA1304, CA1311, CA1862
    public static readonly Expression<
        Func<CruiseApplication, ApplicationSummaryRow>
    > SummaryProjection = application => new ApplicationSummaryRow
    {
        Id = application.Id,
        Number = application.Number,
        Date = application.Date,
        Status = application.Status,
        Note = application.Note,
        RowVersion = application.RowVersion,
        HasFormA = application.FormA != null,
        HasFormB = application.FormB != null,
        HasFormC = application.FormC != null,
        FormAYear = application.FormA != null ? application.FormA.Year : null,
        CruiseManagerId =
            application.FormA != null ? application.FormA.CruiseManagerId : (Guid?)null,
        DeputyManagerId =
            application.FormA != null ? application.FormA.DeputyManagerId : (Guid?)null,
        CruiseHours = application.FormA != null ? application.FormA.CruiseHours : null,
        AcceptablePeriodBeg =
            application.FormA != null ? application.FormA.AcceptablePeriodBeg : null,
        AcceptablePeriodEnd =
            application.FormA != null ? application.FormA.AcceptablePeriodEnd : null,
        OptimalPeriodBeg = application.FormA != null ? application.FormA.OptimalPeriodBeg : null,
        OptimalPeriodEnd = application.FormA != null ? application.FormA.OptimalPeriodEnd : null,
        PrecisePeriodStart =
            application.FormA != null ? application.FormA.PrecisePeriodStart : null,
        PrecisePeriodEnd = application.FormA != null ? application.FormA.PrecisePeriodEnd : null,
        UgUnitsPoints = application.FormA != null ? application.FormA.UgUnitsPoints : null,
        ResearchTaskPoints =
            application.FormA != null
                ? application.FormA.FormAResearchTasks.Sum(task => (long)task.Points)
                : 0L,
        ContractsPoints =
            application.FormA != null
                ? application.FormA.FormAContracts.Sum(contract => (long)contract.Points)
                : 0L,
        PublicationsPoints =
            application.FormA != null
                ? application.FormA.FormAPublications.Sum(publication => (long)publication.Points)
                : 0L,
        SpubTasksPoints =
            application.FormA != null
                ? application.FormA.FormASpubTasks.Sum(task => (long)task.Points)
                : 0L,
        FinancingAmounts = application
            .FormA!.FormAResearchTasks.Select(task => task.ResearchTask.FinancingAmount)
            .ToList(),
        CruiseStartDate = application.Cruise != null ? application.Cruise.StartDate : null,
        CruiseEndDate = application.Cruise != null ? application.Cruise.EndDate : null,
        EffectsCount =
            application.FormC != null ? application.FormC.ResearchTaskEffects.Count() : 0,
        DoneEffectsCount =
            application.FormC != null
                ? application.FormC.ResearchTaskEffects.Count(effect =>
                    effect.Done.ToLower() == "true"
                )
                : 0,
    };
#pragma warning restore CA1304, CA1311, CA1862

    public Task<Dictionary<Guid, CruiseManagerOptionDto>> LoadManagers(
        IEnumerable<ApplicationSummaryRow> applications,
        CancellationToken cancellationToken
    ) =>
        identityService.GetCruiseManagerOptionsByIds(
            applications
                .Where(application => application.HasFormA)
                .SelectMany(application =>
                    new[] { application.CruiseManagerId!.Value, application.DeputyManagerId!.Value }
                ),
            cancellationToken
        );

    public Task<Dictionary<Guid, CruiseManagerOptionDto>> LoadManagers(
        IEnumerable<CruiseApplication> applications,
        CancellationToken cancellationToken
    ) =>
        identityService.GetCruiseManagerOptionsByIds(
            applications
                .Where(application => application.FormA is not null)
                .SelectMany(application =>
                    new[] { application.FormA!.CruiseManagerId, application.FormA.DeputyManagerId }
                ),
            cancellationToken
        );

    public CruiseApplicationSummary Create(
        ApplicationSummaryRow application,
        IReadOnlyDictionary<Guid, CruiseManagerOptionDto> managers
    )
    {
        var hasValidAcceptablePeriod = HasValidPeriod(
            application.AcceptablePeriodBeg,
            application.AcceptablePeriodEnd
        );
        var hasValidOptimalPeriod = HasValidPeriod(
            application.OptimalPeriodBeg,
            application.OptimalPeriodEnd
        );
        var year = ReadYear(application.HasFormA, application.FormAYear);
        var hasValidCruiseDates =
            TryReadCruiseDate(application.CruiseStartDate, out var startDate)
            & TryReadCruiseDate(application.CruiseEndDate, out var endDate);
        var invalidValues = new (bool IsValid, string Label)[]
        {
            (year is not null, "rok rejsu"),
            (hasValidCruiseDates, "data rejsu"),
            (hasValidAcceptablePeriod && hasValidOptimalPeriod, "okres rejsu"),
            (
                !application.HasFormA || application.FinancingAmounts.All(HasValidAmount),
                "kwota finansowania"
            ),
        }
            .Where(value => !value.IsValid)
            .Select(value => value.Label)
            .ToList();
        if (invalidValues.Count > 0)
            LogInvalidValues(application.Id, invalidValues);

        var dto = new CruiseApplicationSummary
        {
            Id = application.Id,
            Number = application.Number.ToString(CultureInfo.InvariantCulture),
            Date = application.Date,
            Year = year,
            CruiseManagerId = application.CruiseManagerId ?? Guid.Empty,
            DeputyManagerId = application.DeputyManagerId ?? Guid.Empty,
            HasFormA = application.HasFormA,
            HasFormB = application.HasFormB,
            HasFormC = application.HasFormC,
            Status = application.Status,
            Note = application.Note,
            CruiseHours = application.CruiseHours,
            AcceptablePeriodBeg = hasValidAcceptablePeriod ? application.AcceptablePeriodBeg : null,
            AcceptablePeriodEnd = hasValidAcceptablePeriod ? application.AcceptablePeriodEnd : null,
            OptimalPeriodBeg = hasValidOptimalPeriod ? application.OptimalPeriodBeg : null,
            OptimalPeriodEnd = hasValidOptimalPeriod ? application.OptimalPeriodEnd : null,
            PrecisePeriodStart = application.PrecisePeriodStart,
            PrecisePeriodEnd = application.PrecisePeriodEnd,
            StartDate = startDate,
            EndDate = endDate,
            InvalidStoredValues = invalidValues,
            Revision = application.RowVersion.ToRevision(),
        };

        AddManagers(application.CruiseManagerId, application.DeputyManagerId, dto, managers);
        dto.Points = application.HasFormA
            ? application.ResearchTaskPoints
                + application.ContractsPoints
                + int.Parse(application.UgUnitsPoints!, CultureInfo.InvariantCulture)
                + application.PublicationsPoints
                + application.SpubTasksPoints
            : 0;
        AddEffectsDoneRate(application, dto);
        AddCruiseDays(dto);

        return dto;
    }

    public CruiseApplicationCandidateResponse CreateCandidate(
        CruiseApplication application,
        IReadOnlyDictionary<Guid, CruiseManagerOptionDto> managers
    )
    {
        var manager = application.FormA?.CruiseManagerId is { } managerId
            ? managers.GetValueOrDefault(managerId)
            : null;
        var year = ReadYear(application.FormA is not null, application.FormA?.Year);
        if (year is null)
            LogInvalidValues(application.Id, ["rok rejsu"]);

        return new CruiseApplicationCandidateResponse
        {
            Id = application.Id,
            Number = application.Number.ToString(CultureInfo.InvariantCulture),
            Year = year,
            CruiseManagerId = application.FormA?.CruiseManagerId ?? Guid.Empty,
            DeputyManagerId = application.FormA?.DeputyManagerId ?? Guid.Empty,
            HasFormA = application.FormA is not null,
            HasFormB = application.FormB is not null,
            HasFormC = application.FormC is not null,
            CruiseManagerFirstName = manager?.FirstName ?? string.Empty,
            CruiseManagerLastName = manager?.LastName ?? string.Empty,
            Points = evaluator.GetPointsSum(application),
            CruiseId = application.Cruise?.Id,
            CruiseNumber = application.Cruise?.Number,
            PrecisePeriodStart = application.FormA?.PrecisePeriodStart,
            PrecisePeriodEnd = application.FormA?.PrecisePeriodEnd,
            PrecisePeriodStartTime = application.FormA?.PrecisePeriodStartTime,
            PrecisePeriodEndTime = application.FormA?.PrecisePeriodEndTime,
        };
    }

    public async Task<CruiseApplicationEvaluation> CreateEvaluationDetails(
        CruiseApplication application
    )
    {
        var form = application.FormA;
        return new CruiseApplicationEvaluation
        {
            FormAResearchTasks = form?.FormAResearchTasks.Select(
                    ApplicationMappings.ToScoredResearchTask
                )
                .ToList()
                ?? [],
            FormAContracts = await CreateContracts(form),
            UgTeams = form?.FormAUgUnits.Select(ApplicationMappings.ToNamedUgTeam).ToList() ?? [],
            GuestTeams = form?.FormAGuestUnits.Select(ApplicationMappings.ToGuestTeamFields)
                .ToList()
                ?? [],
            UgUnitsPoints = form?.UgUnitsPoints ?? "0",
            FormAPublications = form?.FormAPublications.Select(
                    ApplicationMappings.ToScoredPublication
                )
                .ToList()
                ?? [],
            FormASpubTasks = form?.FormASpubTasks.Select(ApplicationMappings.ToScoredSpubTask)
                .ToList()
                ?? [],
            EffectsPoints = application.EffectsPoints.ToString(CultureInfo.InvariantCulture),
        };
    }

    private void LogInvalidValues(Guid applicationId, List<string> invalidValues)
    {
        if (ReportedApplications.TryAdd(applicationId, 0))
            logger.LogError(
                "Application {ApplicationId} has invalid stored values: {InvalidValues}",
                applicationId,
                invalidValues
            );
    }

    private static int? ReadYear(bool hasFormA, string? storedYear) =>
        !hasFormA ? 0
        : PlanningEndpoints.TryParseYear(storedYear, out var year) ? year
        : null;

    private static bool TryReadCruiseDate(string? stored, out DateTime? date)
    {
        date = null;
        if (string.IsNullOrEmpty(stored))
            return true;

        if (
            !DateTime.TryParseExact(
                stored,
                StoredCruiseDateFormats,
                CultureInfo.InvariantCulture,
                DateTimeStyles.RoundtripKind,
                out var parsed
            )
        )
            return false;

        date = parsed;
        return true;
    }

    private static bool HasValidPeriod(string? start, string? end) =>
        string.IsNullOrEmpty(start) && string.IsNullOrEmpty(end)
        || PlanningEndpoints.TryParsePeriodEdge(start, out var startEdge)
            && PlanningEndpoints.TryParsePeriodEdge(end, out var endEdge)
            && startEdge <= endEdge;

    private static bool HasValidAmount(string? amount) =>
        string.IsNullOrEmpty(amount)
        || decimal.TryParse(
            amount,
            NumberStyles.AllowDecimalPoint,
            CultureInfo.InvariantCulture,
            out _
        );

    private static void AddManagers(
        Guid? cruiseManagerId,
        Guid? deputyManagerId,
        CruiseApplicationSummary dto,
        IReadOnlyDictionary<Guid, CruiseManagerOptionDto> managers
    )
    {
        if (cruiseManagerId is { } managerId)
        {
            var manager = managers.GetValueOrDefault(managerId);
            dto.CruiseManagerEmail = manager?.Email ?? string.Empty;
            dto.CruiseManagerFirstName = manager?.FirstName ?? string.Empty;
            dto.CruiseManagerLastName = manager?.LastName ?? string.Empty;
        }

        if (deputyManagerId is { } deputyId)
        {
            var deputy = managers.GetValueOrDefault(deputyId);
            dto.DeputyManagerEmail = deputy?.Email ?? string.Empty;
            dto.DeputyManagerFirstName = deputy?.FirstName ?? string.Empty;
            dto.DeputyManagerLastName = deputy?.LastName ?? string.Empty;
        }
    }

    private static void AddEffectsDoneRate(
        ApplicationSummaryRow application,
        CruiseApplicationSummary dto
    )
    {
        if (!application.HasFormC || application.EffectsCount == 0)
            return;

        dto.EffectsDoneRate =
            $"{100 * (float)application.DoneEffectsCount / application.EffectsCount:f2}%";
    }

    private static void AddCruiseDays(CruiseApplicationSummary dto)
    {
        if (string.IsNullOrEmpty(dto.CruiseHours))
        {
            dto.CruiseDays = null;
            return;
        }

        if (int.TryParse(dto.CruiseHours, out var hours))
        {
            var days = hours / 24f;
            dto.CruiseDays = days > 0 ? days : null;
        }
    }

    private async Task<List<ScoredContract>> CreateContracts(FormA? form)
    {
        if (form is null)
            return [];

        var result = new List<ScoredContract>();
        foreach (var contract in form.FormAContracts)
        {
            result.Add(await contracts.Create(contract));
        }

        return result;
    }
}

internal sealed class ApplicationSummaryRow
{
    public Guid Id { get; init; }
    public int Number { get; init; }
    public DateOnly Date { get; init; }
    public CruiseApplicationStatus Status { get; init; }
    public string? Note { get; init; }
    public byte[] RowVersion { get; init; } = [];
    public bool HasFormA { get; init; }
    public bool HasFormB { get; init; }
    public bool HasFormC { get; init; }
    public string? FormAYear { get; init; }
    public Guid? CruiseManagerId { get; init; }
    public Guid? DeputyManagerId { get; init; }
    public string? CruiseHours { get; init; }
    public string? AcceptablePeriodBeg { get; init; }
    public string? AcceptablePeriodEnd { get; init; }
    public string? OptimalPeriodBeg { get; init; }
    public string? OptimalPeriodEnd { get; init; }
    public DateTime? PrecisePeriodStart { get; init; }
    public DateTime? PrecisePeriodEnd { get; init; }
    public string? UgUnitsPoints { get; init; }
    public long ResearchTaskPoints { get; init; }
    public long ContractsPoints { get; init; }
    public long PublicationsPoints { get; init; }
    public long SpubTasksPoints { get; init; }
    public List<string?> FinancingAmounts { get; init; } = [];
    public string? CruiseStartDate { get; init; }
    public string? CruiseEndDate { get; init; }
    public int EffectsCount { get; init; }
    public int DoneEffectsCount { get; init; }
}
