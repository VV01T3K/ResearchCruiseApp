using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications;

public static class FormContextEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        group
            .MapGet("/form-a/options", GetFormAContext)
            .WithName("GetApplicationFormAContext")
            .WithSummary("Get authenticated Form A context.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .RequireAuthorization(AuthorizationPolicies.ApplicationReaders);

        // Tabs still running 3.2.5 cannot load scans separately and would save contracts without them.
        group
            .MapGet("/form-a/context", GetFormAContextWithScans)
            .ExcludeFromDescription()
            .RequireAuthorization(AuthorizationPolicies.ApplicationReaders);

        group
            .MapGet("/form-b/context", GetFormBContext)
            .WithName("GetApplicationFormBContext")
            .WithSummary("Get authenticated Form B context.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);

        group
            .MapGet("/contracts/{contractId:guid}/scans", GetHistoricalContractScans)
            .WithName("GetHistoricalContractScans")
            .WithSummary("Get scans for a historical contract.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAuthorization(AuthorizationPolicies.ApplicationReaders);
    }

    private static async Task<Ok<FormAOptions>> GetFormAContext(
        Guid? applicationId,
        FormInitValuesReader forms,
        CancellationToken cancellationToken
    )
    {
        return TypedResults.Ok(
            await forms.CreateFormA(applicationId, withScans: false, cancellationToken)
        );
    }

    private static async Task<Ok<FormAOptions>> GetFormAContextWithScans(
        Guid? applicationId,
        FormInitValuesReader forms,
        CancellationToken cancellationToken
    )
    {
        return TypedResults.Ok(
            await forms.CreateFormA(applicationId, withScans: true, cancellationToken)
        );
    }

    private static async Task<Ok<FormBOptions>> GetFormBContext(
        FormInitValuesReader forms,
        CancellationToken cancellationToken
    )
    {
        return TypedResults.Ok(await forms.CreateFormB(cancellationToken));
    }

    private static async Task<Results<Ok<List<FileContent>>, NotFound>> GetHistoricalContractScans(
        Guid contractId,
        ApplicationDbContext dbContext,
        ContractReader contracts,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var visibilityFilter = await userPermissionVerifier.GetApplicationVisibilityFilter();
        var canAccess = await dbContext
            .CruiseApplications.AsNoTracking()
            .Where(visibilityFilter)
            .AnyAsync(
                application =>
                    (
                        application.FormA != null
                        && application.FormA.FormAContracts.Any(c => c.Contract.Id == contractId)
                    )
                    || (
                        application.FormC != null
                        && application.FormC.Contracts.Any(c => c.Id == contractId)
                    ),
                cancellationToken
            );

        if (!canAccess)
            return TypedResults.NotFound();

        var contract = await dbContext
            .Contracts.AsNoTracking()
            .Include(row => row.Files)
            .SingleOrDefaultAsync(row => row.Id == contractId, cancellationToken);

        if (contract is null)
            return TypedResults.NotFound();

        return TypedResults.Ok(await contracts.ReadScans(contract));
    }
}
