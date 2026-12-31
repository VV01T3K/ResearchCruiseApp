using System.Globalization;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Api.Cruises;
using ResearchCruiseApp.Application.ExternalServices.Persistence.Repositories;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications;

public static class CatalogEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        Delegate getAll = GetAll;
        Delegate getFilterCounts = GetFilterCounts;
#pragma warning disable RDG002
        group
            .MapGet("", getAll)
            .WithName("GetApplications")
            .WithSummary("Get visible applications.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);

        group
            .MapGet("/filter-counts", getFilterCounts)
            .WithName("GetApplicationFilterCounts")
            .WithSummary("Count visible applications for each filter option.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);
#pragma warning restore RDG002

        group
            .MapGet("/managers", GetManagers)
            .WithName("GetApplicationManagers")
            .WithSummary("Get managers of applications visible to the current user.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);

        group
            .MapGet("/{applicationId:guid}", Get)
            .WithName("GetApplication")
            .WithSummary("Get one visible application.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);
    }

    private static async Task<Ok<ApplicationsPageResponse>> GetAll(
        string? cursor,
        int[]? number,
        DateOnly[]? date,
        string[]? status,
        int[]? year,
        Guid[]? cruiseManager,
        ApplicationReader projection,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken,
        int? pageSize = null,
        string sortBy = "number",
        bool descending = true
    )
    {
        var hasCursor = CruiseApplicationsCursor.TryDecode(
            cursor,
            sortBy,
            out var cursorSortValue,
            out var cursorId
        );
        var clampedPageSize = Math.Clamp(pageSize ?? 20, 1, 100);

        var filter = CreateFilter(number, date, status, year, cruiseManager);

        var query = dbContext
            .CruiseApplications.AsNoTracking()
            .Where(await userPermissionVerifier.GetApplicationVisibilityFilter())
            .ApplyFilter(filter);

        query = sortBy switch
        {
            "date" => query.ApplyDateSort(
                hasCursor ? cursorSortValue : null,
                hasCursor ? cursorId : (Guid?)null,
                descending
            ),
            "year" => query.ApplyYearSort(
                hasCursor ? cursorSortValue : null,
                hasCursor ? cursorId : (Guid?)null,
                descending
            ),
            _ => query.ApplyNumberSort(
                hasCursor ? cursorSortValue : null,
                hasCursor ? cursorId : (Guid?)null,
                descending
            ),
        };

        var applications = await query
            .Take(clampedPageSize + 1)
            .Select(ApplicationReader.SummaryProjection)
            .AsSplitQuery()
            .ToListAsync(cancellationToken);
        var hasMore = applications.Count > clampedPageSize;
        if (hasMore)
            applications.RemoveAt(clampedPageSize);

        var managers = await projection.LoadManagers(applications, cancellationToken);
        var visibleApplications = applications
            .Select(application =>
                ApplicationResponse.From(projection.Create(application, managers))
            )
            .ToList();

        var nextCursor = hasMore
            ? CruiseApplicationsCursor.Encode(
                GetSortValue(applications[^1], sortBy),
                applications[^1].Id
            )
            : null;

        return TypedResults.Ok(new ApplicationsPageResponse(visibleApplications, nextCursor));
    }

    private static CruiseApplicationsFilter CreateFilter(
        int[]? number,
        DateOnly[]? date,
        string[]? status,
        int[]? year,
        Guid[]? cruiseManager
    ) =>
        new(
            number?.ToList(),
            date?.ToList(),
            status
                ?.Select(s =>
                    Enum.TryParse<CruiseApplicationStatus>(s, ignoreCase: true, out var parsed)
                        ? parsed
                        : (CruiseApplicationStatus?)null
                )
                .Where(s => s.HasValue)
                .Select(s => s!.Value)
                .ToList(),
            year?.ToList(),
            cruiseManager?.ToList()
        );

    private static string GetSortValue(ApplicationSummaryRow application, string sortBy) =>
        sortBy switch
        {
            "date" => application.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            "year" => application.FormAYear!,
            _ => application.Number.ToString(CultureInfo.InvariantCulture),
        };

    private static async Task<Ok<ApplicationFilterCountsResponse>> GetFilterCounts(
        int[]? number,
        DateOnly[]? date,
        string[]? status,
        int[]? year,
        Guid[]? cruiseManager,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var filter = CreateFilter(number, date, status, year, cruiseManager);
        var visible = dbContext
            .CruiseApplications.AsNoTracking()
            .Where(await userPermissionVerifier.GetApplicationVisibilityFilter());

        var years = await visible
            .ApplyFilter(filter with { Years = null })
            .Where(a => a.FormA != null)
            .GroupBy(a => a.FormA!.Year)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToListAsync(cancellationToken);
        var statuses = await visible
            .ApplyFilter(filter with { Statuses = null })
            .GroupBy(a => a.Status)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToDictionaryAsync(group => group.Key, group => group.Count, cancellationToken);
        var cruiseManagers = await visible
            .ApplyFilter(filter with { CruiseManagerIds = null })
            .Where(a => a.FormA != null)
            .GroupBy(a => a.FormA!.CruiseManagerId)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToDictionaryAsync(group => group.Key, group => group.Count, cancellationToken);

        return TypedResults.Ok(
            new ApplicationFilterCountsResponse(
                years
                    .Where(group => PlanningEndpoints.TryParseYear(group.Key, out _))
                    .ToDictionary(group => group.Key!, group => group.Count),
                statuses,
                cruiseManagers
            )
        );
    }

    private static async Task<Ok<List<ApplicationPersonResponse>>> GetManagers(
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var managerGuids = await dbContext
            .CruiseApplications.AsNoTracking()
            .Where(await userPermissionVerifier.GetApplicationVisibilityFilter())
            .Where(a => a.FormA != null)
            .Select(a => a.FormA!.CruiseManagerId)
            .Distinct()
            .ToListAsync(cancellationToken);

        if (managerGuids.Count == 0)
            return TypedResults.Ok(new List<ApplicationPersonResponse>());

        var managerIds = managerGuids.Select(id => id.ToString()).ToList();
        var managers = await dbContext
            .Users.AsNoTracking()
            .Where(u => managerIds.Contains(u.Id))
            .OrderBy(u => u.LastName)
            .ThenBy(u => u.FirstName)
            .ThenBy(u => u.Id)
            .Select(u => new ApplicationPersonResponse(
                Guid.Parse(u.Id),
                u.Email ?? string.Empty,
                u.FirstName,
                u.LastName
            ))
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(managers);
    }

    private static async Task<Results<Ok<ApplicationResponse>, NotFound>> Get(
        Guid applicationId,
        ApplicationReader applications,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var application = await dbContext
            .CruiseApplications.AsNoTracking()
            .Where(await userPermissionVerifier.GetApplicationVisibilityFilter())
            .Where(application => application.Id == applicationId)
            .Select(ApplicationReader.SummaryProjection)
            .AsSplitQuery()
            .SingleOrDefaultAsync(cancellationToken);
        if (application is null)
        {
            return TypedResults.NotFound();
        }

        var managers = await applications.LoadManagers([application], cancellationToken);
        return TypedResults.Ok(
            ApplicationResponse.From(applications.Create(application, managers))
        );
    }
}
