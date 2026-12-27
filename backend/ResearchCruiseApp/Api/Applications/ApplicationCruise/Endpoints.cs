using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications;

public static class ApplicationCruiseEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        group
            .MapGet("/{applicationId:guid}/cruise", Get)
            .WithName("GetApplicationCruise")
            .WithSummary("Get the visible cruise linked to an application.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);
    }

    private static async Task<Results<Ok<ApplicationCruiseResponse>, NotFound>> Get(
        Guid applicationId,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        IdentityService identityService,
        ApplicationScoringService evaluator,
        CancellationToken cancellationToken
    )
    {
        var application = await dbContext
            .CruiseApplications.AsNoTracking()
            .IncludeFormA()
            .IncludeCruise()
            .SingleOrDefaultAsync(
                application => application.Id == applicationId,
                cancellationToken
            );
        if (
            application?.Cruise is null
            || !await userPermissionVerifier.CanCurrentUserViewForm(application)
        )
        {
            return TypedResults.NotFound();
        }

        application.Cruise.CruiseApplications = await dbContext
            .CruiseApplications.AsNoTracking()
            .Where(candidate =>
                candidate.Cruise != null && candidate.Cruise.Id == application.Cruise.Id
            )
            .IncludeFormA()
            .IncludeFormAPoints()
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(
            await ApplicationCruiseResponse.From(application.Cruise, identityService, evaluator)
        );
    }
}
