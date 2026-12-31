using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications;

public static class EvaluationEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        group
            .MapGet("/{applicationId:guid}/evaluation", Get)
            .WithName("GetApplicationEvaluation")
            .WithSummary("Get application evaluation details.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);
    }

    private static async Task<
        Results<Ok<CruiseApplicationEvaluation>, NotFound, ProblemHttpResult>
    > Get(
        Guid applicationId,
        ApplicationDbContext dbContext,
        ApplicationReader applications,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var query = dbContext
            .CruiseApplications.AsNoTracking()
            .AsSplitQuery()
            .IncludeFormA()
            .Include(a => a.FormA!.FormAResearchTasks)
                .ThenInclude(t => t.ResearchTask)
            .Include(a => a.FormA!.FormAContracts)
                .ThenInclude(c => c.Contract)
                    .ThenInclude(c => c.Files)
            .Include(a => a.FormA!.FormAUgUnits)
                .ThenInclude(u => u.UgUnit)
            .Include(a => a.FormA!.FormAGuestUnits)
                .ThenInclude(u => u.GuestUnit)
            .Include(a => a.FormA!.FormAPublications)
                .ThenInclude(p => p.Publication)
            .Include(a => a.FormA!.FormASpubTasks)
                .ThenInclude(s => s.SpubTask);
        var read = await dbContext.ReadOneRevision(query, applicationId, cancellationToken);
        if (!read.IsSuccess)
            return read.Error!.ToProblemHttpResult();

        var application = read.Data;
        if (
            application is null
            || !await userPermissionVerifier.CanCurrentUserViewCruiseApplication(application)
        )
        {
            return TypedResults.NotFound();
        }

        return TypedResults.Ok(await applications.CreateEvaluationDetails(application));
    }
}
