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
            .ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);
    }

    private static async Task<
        Results<Ok<ApplicationCruiseResponse>, NotFound, ProblemHttpResult>
    > Get(
        Guid applicationId,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        IdentityService identityService,
        ApplicationScoringService evaluator,
        CancellationToken cancellationToken
    )
    {
        var read = await dbContext.ReadOneRevision(
            async () =>
            {
                var application = await dbContext
                    .CruiseApplications.AsNoTracking()
                    .IncludeFormA()
                    .IncludeCruise()
                    .SingleOrDefaultAsync(
                        application => application.Id == applicationId,
                        cancellationToken
                    );
                if (application?.Cruise is { } cruise)
                    cruise.CruiseApplications = await dbContext
                        .CruiseApplications.AsNoTracking()
                        .Where(candidate =>
                            candidate.Cruise != null && candidate.Cruise.Id == cruise.Id
                        )
                        .IncludeFormA()
                        .IncludeFormAPoints()
                        .ToListAsync(cancellationToken);
                return application;
            },
            async application =>
                application?.Cruise is { } cruise
                && !cruise.RowVersion.Matches(
                    (
                        await dbContext
                            .CruiseApplications.Where(current => current.Id == applicationId)
                            .Select(current => current.Cruise!.RowVersion)
                            .SingleOrDefaultAsync(cancellationToken)
                    )?.ToRevision()
                )
        );
        if (!read.IsSuccess)
            return read.Error!.ToProblemHttpResult();

        var application = read.Data;
        if (
            application?.Cruise is null
            || !await userPermissionVerifier.CanCurrentUserViewForm(application)
        )
        {
            return TypedResults.NotFound();
        }

        return TypedResults.Ok(
            await ApplicationCruiseResponse.From(application.Cruise, identityService, evaluator)
        );
    }
}
