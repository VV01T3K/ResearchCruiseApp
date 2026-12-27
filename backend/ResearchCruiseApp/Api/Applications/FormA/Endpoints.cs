using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Api.Cruises;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications;

public static class FormAEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        group
            .MapPost("", Create)
            .WithName("CreateApplication")
            .WithSummary("Create an application from Form A.")
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .WithSerializableTransaction()
            .WithRequestValidation<FormAWriteRequest>()
            .RequireAuthorization(AuthorizationPolicies.ApplicationFormEditors);

        group
            .MapGet("/{applicationId:guid}/form-a", Get)
            .WithName("GetApplicationFormA")
            .WithSummary("Get Form A.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .RequireAuthorization(AuthorizationPolicies.AnyKnownUser);

        group
            .MapPut("/{applicationId:guid}/form-a", Update)
            .WithName("UpdateApplicationFormA")
            .WithSummary("Update Form A.")
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSerializableTransaction()
            .WithRequestValidation<FormAWriteRequest>()
            .RequireAuthorization(AuthorizationPolicies.ApplicationFormEditors);
    }

    private static async Task<Results<Created, ProblemHttpResult>> Create(
        FormAWriteRequest request,
        FormAFactory forms,
        ApplicationFactory applications,
        ApplicationDbContext dbContext,
        ApplicationScoringService cruiseApplicationEvaluator,
        SupervisorInvitationService cruiseApplicationsService,
        GlobalizationService globalizationService,
        CancellationToken cancellationToken
    )
    {
        if (!request.Draft)
        {
            var periodValidation = await ValidatePrecisePeriodAgainstBlockades(
                request.Form,
                dbContext,
                globalizationService,
                cancellationToken
            );
            if (!periodValidation.IsSuccess)
                return periodValidation.Error!.ToProblemHttpResult();
        }

        var formAResult = await forms.Create(request.Form, cancellationToken);
        if (!formAResult.IsSuccess)
            return formAResult.Error!.ToProblemHttpResult();

        var application = applications.Create(formAResult.Data!, request.Form.Note, request.Draft);
        await dbContext.CruiseApplications.AddAsync(application, cancellationToken);
        await cruiseApplicationEvaluator.Evaluate(application, request.Draft, cancellationToken);
        await dbContext.SaveChangesAsync(cancellationToken);

        if (!request.Draft)
            await cruiseApplicationsService.SendRequestToSupervisor(
                application,
                request.Form.SupervisorEmail
            );

        return TypedResults.Created();
    }

    private static async Task<Results<Ok<FormAFields>, NotFound, ProblemHttpResult>> Get(
        Guid applicationId,
        ApplicationDbContext dbContext,
        FormReader forms,
        UserPermissionVerifier userPermissionVerifier,
        CancellationToken cancellationToken
    )
    {
        var query = dbContext
            .CruiseApplications.AsNoTracking()
            .IncludeFormA()
            .IncludeFormAContent()
            .IncludeFormAResearchAreaFiles()
            .IncludeFormAContractFiles();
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
            application?.FormA is null
            || !await userPermissionVerifier.CanCurrentUserViewForm(application)
        )
            return TypedResults.NotFound();

        var fields = await forms.Create(application.FormA);
        fields.Revision = application.RowVersion.ToRevision();
        return TypedResults.Ok(fields);
    }

    private static async Task<Results<Ok<RevisionResponse>, ProblemHttpResult>> Update(
        Guid applicationId,
        FormAWriteRequest request,
        UserPermissionVerifier userPermissionVerifier,
        ApplicationDbContext dbContext,
        FormAFactory forms,
        FormDeletionService formsService,
        SupervisorInvitationService cruiseApplicationsService,
        ApplicationScoringService cruiseApplicationEvaluator,
        GlobalizationService globalizationService,
        CancellationToken cancellationToken
    )
    {
        var application = await dbContext
            .CruiseApplications.IncludeFormA()
            .IncludeFormAContent()
            .IncludeFormAResearchAreaFiles()
            .IncludeFormAContractFiles()
            .SingleOrDefaultAsync(candidate => candidate.Id == applicationId, cancellationToken);
        if (application is null || !await userPermissionVerifier.CanCurrentUserAddForm(application))
            return Error.ResourceNotFound().ToProblemHttpResult();
        if (!application.RowVersion.Matches(request.Form.Revision))
            return Revisions.StaleRevision();
        if (application.Status != CruiseApplicationStatus.Draft)
            return Error
                .ForbiddenOperation("Zgłoszenie nie jest już w stanie wersji roboczej.")
                .ToProblemHttpResult();

        if (!request.Draft)
        {
            var periodValidation = await ValidatePrecisePeriodAgainstBlockades(
                request.Form,
                dbContext,
                globalizationService,
                cancellationToken
            );
            if (!periodValidation.IsSuccess)
                return periodValidation.Error!.ToProblemHttpResult();
        }

        var oldFormA = application.FormA;
        var formAResult = await forms.Create(request.Form, cancellationToken, oldFormA);
        if (!formAResult.IsSuccess)
            return formAResult.Error!.ToProblemHttpResult();

        if (request.Draft)
            application.Note = request.Form.Note;
        else
        {
            application.Date = globalizationService.GetCurrentDate();
            application.Status = CruiseApplicationStatus.WaitingForSupervisor;
        }
        application.FormA = formAResult.Data!;

        await cruiseApplicationEvaluator.Evaluate(application, request.Draft, cancellationToken);

        // Persist replacement references before cleanup counts shared child rows.
        // The surrounding transaction still rolls back the complete submission on failure.
        await dbContext.SaveChangesAsync(cancellationToken);

        if (oldFormA is not null)
            await formsService.DeleteFormA(oldFormA, cancellationToken);

        await dbContext.SaveChangesAsync(cancellationToken);

        if (!request.Draft)
            await cruiseApplicationsService.SendRequestToSupervisor(
                application,
                request.Form.SupervisorEmail
            );

        return TypedResults.Ok(new RevisionResponse(application.RowVersion.ToRevision()));
    }

    private static async Task<Result> ValidatePrecisePeriodAgainstBlockades(
        FormAFields request,
        ApplicationDbContext dbContext,
        GlobalizationService globalizationService,
        CancellationToken cancellationToken
    )
    {
        if (request.PrecisePeriodStart is null || request.PrecisePeriodEnd is null)
            return Result.Empty;
        if (!int.TryParse(request.Year, out _))
            return Error.InvalidArgument("Rok w zgłoszeniu ma niepoprawny format.");

        double cruiseDurationDays = 0;
        if (
            !string.IsNullOrWhiteSpace(request.CruiseHours)
            && uint.TryParse(request.CruiseHours, out var cruiseHours)
        )
            cruiseDurationDays = cruiseHours / 24.0;

        var blockingCruises = await dbContext
            .Cruises.AsNoTracking()
            .Where(cruise =>
                cruise.ShipUnavailable
                && (cruise.Status == CruiseStatus.New || cruise.Status == CruiseStatus.Confirmed)
            )
            .Select(cruise => new { cruise.StartDate, cruise.EndDate })
            .ToListAsync(cancellationToken);
        var blockades = blockingCruises
            .Select(cruise =>
                PlanningEndpoints.TryParseUtc(cruise.StartDate, out var start)
                && PlanningEndpoints.TryParseUtc(cruise.EndDate, out var end)
                && start <= end
                    ? ((DateTime Start, DateTime End)?)(start, end)
                    : null
            )
            .OfType<(DateTime Start, DateTime End)>();

        return CruiseWindowAvailability.HasNoFreeWindow(
            globalizationService.GetPolishTimeUtc(
                request.PrecisePeriodStart.Value,
                request.PrecisePeriodStartTime
            ),
            globalizationService.GetPolishTimeUtc(
                request.PrecisePeriodEnd.Value,
                request.PrecisePeriodEndTime,
                1
            ),
            cruiseDurationDays,
            blockades
        )
            ? Error.Conflict("Podany dokładny termin koliduje z innymi rejsami blokującymi statek.")
            : Result.Empty;
    }
}
