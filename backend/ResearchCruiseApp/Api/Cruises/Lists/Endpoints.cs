using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Cruises;

public static class ListsEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        MapGetAll(group);
        MapGetById(group);
    }

    private static void MapGetAll(RouteGroupBuilder group)
    {
        group
            .MapGet("", GetAll)
            .WithName("GetCruises")
            .WithSummary("Get visible cruises.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);
    }

    private static void MapGetById(RouteGroupBuilder group)
    {
        group
            .MapGet("/{cruiseId:guid}", GetById)
            .WithName("GetCruise")
            .WithSummary("Get one visible cruise.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);
    }

    private static async Task<Results<Ok<List<CruiseResponse>>, ProblemHttpResult>> GetAll(
        IdentityService identityService,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var visibilityFilter = await userPermissionVerifier.GetCruiseVisibilityFilter();
        var applicationScope = await userPermissionVerifier.GetApplicationVisibilityScope();
        var visible = dbContext.Cruises.AsNoTracking().Where(visibilityFilter);
        var read = await dbContext.ReadOneRevision(
            () =>
                visible
                    .AsSplitQuery()
                    .Select(CruiseResponse.BuildProjection(applicationScope))
                    .ToListAsync(cancellationToken),
            async rows =>
                !rows.Select(cruise => cruise.RowVersion.ToRevision())
                    .ToHashSet()
                    .SetEquals(
                        (
                            await visible
                                .Select(cruise => cruise.RowVersion)
                                .ToListAsync(cancellationToken)
                        ).Select(rowVersion => rowVersion.ToRevision())
                    )
        );
        if (!read.IsSuccess)
            return read.Error!.ToProblemHttpResult();

        var cruises = read.Data!;

        var managers = await CruiseResponse.LoadManagers(
            cruises,
            identityService,
            cancellationToken
        );
        var visibleCruises = cruises
            .Select(cruise => CruiseResponse.From(cruise, managers))
            .ToList();

        return TypedResults.Ok(visibleCruises);
    }

    private static async Task<Results<Ok<CruiseResponse>, NotFound, ProblemHttpResult>> GetById(
        Guid cruiseId,
        IdentityService identityService,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var visibilityFilter = await userPermissionVerifier.GetCruiseVisibilityFilter();
        var applicationScope = await userPermissionVerifier.GetApplicationVisibilityScope();
        var visible = dbContext
            .Cruises.AsNoTracking()
            .Where(visibilityFilter)
            .Where(cruise => cruise.Id == cruiseId);
        var read = await dbContext.ReadOneRevision(
            () =>
                visible
                    .AsSplitQuery()
                    .Select(CruiseResponse.BuildProjection(applicationScope))
                    .SingleOrDefaultAsync(cancellationToken),
            async row =>
                row is not null
                && !row.RowVersion.Matches(
                    (
                        await visible
                            .Select(cruise => cruise.RowVersion)
                            .SingleOrDefaultAsync(cancellationToken)
                    )?.ToRevision()
                )
        );
        if (!read.IsSuccess)
            return read.Error!.ToProblemHttpResult();

        var cruise = read.Data;
        if (cruise is null)
        {
            return TypedResults.NotFound();
        }

        var managers = await CruiseResponse.LoadManagers(
            [cruise],
            identityService,
            cancellationToken
        );
        return TypedResults.Ok(CruiseResponse.From(cruise, managers));
    }
}
