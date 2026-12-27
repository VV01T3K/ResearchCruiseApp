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
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);
    }

    private static async Task<Ok<List<CruiseResponse>>> GetAll(
        IdentityService identityService,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var visibilityFilter = await userPermissionVerifier.GetCruiseVisibilityFilter();
        var applicationScope = await userPermissionVerifier.GetApplicationVisibilityScope();
        var cruises = await dbContext
            .Cruises.AsNoTracking()
            .Where(visibilityFilter)
            .Select(CruiseResponse.BuildProjection(applicationScope))
            .ToListAsync(cancellationToken);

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

    private static async Task<Results<Ok<CruiseResponse>, NotFound>> GetById(
        Guid cruiseId,
        IdentityService identityService,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var visibilityFilter = await userPermissionVerifier.GetCruiseVisibilityFilter();
        var applicationScope = await userPermissionVerifier.GetApplicationVisibilityScope();
        var cruise = await dbContext
            .Cruises.AsNoTracking()
            .Where(visibilityFilter)
            .Where(current => current.Id == cruiseId)
            .Select(CruiseResponse.BuildProjection(applicationScope))
            .SingleOrDefaultAsync(cancellationToken);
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
