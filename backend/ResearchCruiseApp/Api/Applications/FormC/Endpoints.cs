using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications;

public static class FormCEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        group
            .MapGet("/{applicationId:guid}/form-c", Get)
            .WithName("GetApplicationFormC")
            .WithSummary("Get Form C.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);

        group
            .MapPut("/{applicationId:guid}/form-c", Update)
            .WithName("UpdateApplicationFormC")
            .WithSummary("Create or replace Form C.")
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSerializableTransaction()
            .WithRequestValidation<FormCWriteRequest>()
            .RequireAuthorization(AuthorizationPolicies.ApplicationFormEditors);

        group
            .MapPut("/{applicationId:guid}/form-c/refill", Refill)
            .WithName("RefillApplicationFormC")
            .WithSummary("Return Form C to editable state.")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSerializableTransaction()
            .RequireAuthorization(AuthorizationPolicies.AdministratorsOrShipowners);
    }

    private static async Task<Results<Ok<FormCFields>, NotFound, ProblemHttpResult>> Get(
        Guid applicationId,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        FormReader forms,
        CancellationToken cancellationToken
    )
    {
        var query = dbContext
            .CruiseApplications.AsNoTracking()
            .IncludeFormA()
            .IncludeFormC()
            .IncludeFormCContent()
            .IncludeCruise();
        var read = await dbContext.ReadOneRevision(
            () =>
                query.SingleOrDefaultAsync(
                    application => application.Id == applicationId,
                    cancellationToken
                ),
            async application =>
                application is not null
                && !application.RowVersion.Matches(
                    (
                        await dbContext
                            .CruiseApplications.Where(current => current.Id == applicationId)
                            .Select(current => current.RowVersion)
                            .SingleOrDefaultAsync(cancellationToken)
                    )?.ToRevision()
                )
        );
        if (!read.IsSuccess)
            return read.Error!.ToProblemHttpResult();

        var application = read.Data;
        if (
            application?.FormC is null
            || !await userPermissionVerifier.CanCurrentUserViewForm(application)
        )
            return TypedResults.NotFound();

        var fields = await forms.Create(application.FormC);
        fields.Revision = application.RowVersion.ToRevision();
        return TypedResults.Ok(fields);
    }

    private static async Task<Results<Ok<RevisionResponse>, ProblemHttpResult>> Update(
        Guid applicationId,
        FormCWriteRequest request,
        FormCFactory forms,
        ApplicationDbContext dbContext,
        UserPermissionVerifier userPermissionVerifier,
        FormDeletionService formsService,
        CruiseEffectService effectsService,
        CancellationToken cancellationToken
    )
    {
        var application = await dbContext
            .CruiseApplications.IncludeFormA()
            .Include(application => application.FormA!.FormAResearchTasks)
                .ThenInclude(task => task.ResearchTask)
            .IncludeFormC()
            .IncludeFormCContent()
            .IncludeCruise()
            .AsSplitQuery()
            .SingleOrDefaultAsync(candidate => candidate.Id == applicationId, cancellationToken);
        if (application is null || !await userPermissionVerifier.CanCurrentUserAddForm(application))
            return Error.ResourceNotFound().ToProblemHttpResult();
        if (!application.RowVersion.Matches(request.Form.Revision))
            return Revisions.StaleRevision();
        if (application.Status != CruiseApplicationStatus.Undertaken)
            return Error.ForbiddenOperation(UpdateRefusal(application)).ToProblemHttpResult();

        var oldFormC = application.FormC;
        var formCResult = await forms.Create(request.Form, cancellationToken);
        if (!formCResult.IsSuccess)
            return formCResult.Error!.ToProblemHttpResult();

        application.FormC = formCResult.Data!;
        if (!request.Draft)
            application.Status = CruiseApplicationStatus.Reported;

        if (oldFormC is not null)
        {
            // Cleanup counts persisted references. Keep the replacement visible within
            // the endpoint transaction before deciding which shared children to delete.
            await dbContext.SaveChangesAsync(cancellationToken);
            await formsService.DeleteFormC(oldFormC, cancellationToken);
        }
        if (!request.Draft)
            await effectsService.EvaluateEffects(application, cancellationToken);

        await dbContext.SaveChangesAsync(cancellationToken);
        return TypedResults.Ok(new RevisionResponse(application.RowVersion.ToRevision()));
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> Refill(
        Guid applicationId,
        ApplicationDbContext dbContext,
        CancellationToken cancellationToken
    )
    {
        var application = await dbContext.CruiseApplications.SingleOrDefaultAsync(
            application => application.Id == applicationId,
            cancellationToken
        );
        if (application is null)
            return Error.ResourceNotFound().ToProblemHttpResult();
        if (application.Status != CruiseApplicationStatus.Reported)
            return Error.InvalidArgument(RefillRefusal(application.Status)).ToProblemHttpResult();

        application.Status = CruiseApplicationStatus.Undertaken;
        await dbContext.SaveChangesAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    private static string UpdateRefusal(CruiseApplication application) =>
        application switch
        {
            { Status: CruiseApplicationStatus.Reported } => "Formularz C został już wysłany.",
            { Status: CruiseApplicationStatus.FormBRequired, Cruise.Status: CruiseStatus.Ended } =>
                "Formularz C można wysłać dopiero po wysłaniu formularza B.",
            _ => "Formularz C można wysłać dopiero po zakończeniu rejsu.",
        };

    private static string RefillRefusal(CruiseApplicationStatus status) =>
        status == CruiseApplicationStatus.Undertaken
            ? "Formularz C jest już dostępny do edycji i czeka na wysłanie przez kierownika rejsu."
            : "Formularz C można cofnąć do edycji dopiero po jego wysłaniu.";
}
