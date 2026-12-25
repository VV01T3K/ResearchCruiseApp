using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications;

public static class CruisePlanningEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        group
            .MapGet("/for-cruise-planning", Get)
            .WithName("GetApplicationsForCruisePlanning")
            .WithSummary("Get applications eligible for cruise planning.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);
    }

    private static async Task<Ok<List<CruiseApplicationCandidateResponse>>> Get(
        Guid? cruiseId,
        ApplicationReader projection,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var visibleApplications = await dbContext
            .CruiseApplications.AsNoTracking()
            .Where(await userPermissionVerifier.GetApplicationVisibilityFilter())
            .Where(application =>
                application.Status == CruiseApplicationStatus.Accepted
                || (
                    cruiseId != null
                    && application.Cruise != null
                    && application.Cruise.Id == cruiseId
                )
            )
            .IncludeForms()
            .IncludeFormAPoints()
            .IncludeCruise()
            .ToListAsync(cancellationToken);

        var managers = await projection.LoadManagers(visibleApplications, cancellationToken);
        return TypedResults.Ok(
            visibleApplications
                .Select(application => projection.CreateCandidate(application, managers))
                .ToList()
        );
    }
}
