using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Cruises;

public static class ExportEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        group
            .MapGet("/export", Handle)
            .WithName("ExportCruises")
            .WithSummary("Export visible cruises for a year.")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);
    }

    private static async Task<Results<Ok<ExportResponse>, ProblemHttpResult>> Handle(
        string year,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        CsvExporter csvExporter,
        GlobalizationService globalizationService,
        CancellationToken cancellationToken
    )
    {
        if (!int.TryParse(year, out var parsedYear) || !PlanningEndpoints.IsValidYear(parsedYear))
        {
            return Error.InvalidArgument("Rok jest niepoprawny.").ToProblemHttpResult();
        }

        var visibilityFilter = await userPermissionVerifier.GetCruiseVisibilityFilter();
        var yearPrefix = $"{parsedYear:D4}-";
        var previousYearEndPrefix = $"{parsedYear - 1:D4}-12-31";
        var cruises = await dbContext
            .Cruises.AsNoTracking()
            .Where(visibilityFilter)
            .Where(cruise =>
                cruise.StartDate.StartsWith(yearPrefix)
                || cruise.StartDate.StartsWith(previousYearEndPrefix)
            )
            .ToListAsync(cancellationToken);
        var timeZone = globalizationService.GetTimeZoneInfo();
        var visibleCruises = cruises
            .Where(cruise =>
                PlanningEndpoints.TryParseUtc(cruise.StartDate, out var start)
                && TimeZoneInfo.ConvertTimeFromUtc(start, timeZone).Year == parsedYear
            )
            .ToList();

        var file = await csvExporter.ExportCruisesToGoogleCalendar(
            visibleCruises,
            cancellationToken
        );
        return TypedResults.Ok(new ExportResponse(file.Name, file.Content));
    }
}
