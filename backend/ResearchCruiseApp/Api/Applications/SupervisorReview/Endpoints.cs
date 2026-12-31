using System.Globalization;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications;

public static class SupervisorReviewEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        group
            .MapGet("/{applicationId:guid}/supervisor-review", Get)
            .WithName("GetApplicationSupervisorReview")
            .WithSummary("Get the anonymous supervisor review view.")
            .ProducesProblem(StatusCodes.Status404NotFound)
            .AllowAnonymous();

        group
            .MapPut("/{applicationId:guid}/supervisor-review/decision", UpdateDecision)
            .WithName("UpdateApplicationSupervisorReviewDecision")
            .WithSummary("Accept or reject an application as the anonymous supervisor.")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSerializableTransaction()
            .AllowAnonymous();

        group
            .MapPost("/{applicationId:guid}/supervisor-review/invitation", ResendInvitation)
            .WithName("ResendApplicationSupervisorReviewInvitation")
            .WithSummary("Send the supervisor review link again to the saved supervisor email.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSerializableTransaction()
            .RequireAuthorization(AuthorizationPolicies.AdministratorsOrShipowners);

        group
            .MapPut("/{applicationId:guid}/supervisor-review/email", UpdateEmail)
            .WithName("UpdateApplicationSupervisorEmail")
            .WithSummary(
                "Correct the supervisor email as the cruise manager and send a new review link."
            )
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSerializableTransaction()
            .WithRequestValidation<SupervisorEmailUpdateRequest>()
            .RequireAuthorization(AuthorizationPolicies.ApplicationFormEditors);
    }

    private static async Task<Results<Ok<SupervisorReviewResponse>, NotFound>> Get(
        Guid applicationId,
        string code,
        ApplicationDbContext dbContext,
        SupervisorInvitationService cruiseApplicationsService,
        FormReader forms,
        FormInitValuesReader formContext,
        CancellationToken cancellationToken
    )
    {
        var reviewAccess = await dbContext
            .CruiseApplications.AsNoTracking()
            .Where(application => application.Id == applicationId)
            .Select(application => new
            {
                HasFormA = application.FormA != null,
                application.SupervisorCode,
            })
            .SingleOrDefaultAsync(cancellationToken);
        if (
            reviewAccess is null
            || !reviewAccess.HasFormA
            || !cruiseApplicationsService.CheckSupervisorCode(reviewAccess.SupervisorCode, code)
        )
            return TypedResults.NotFound();

        var application = await dbContext
            .CruiseApplications.AsNoTracking()
            .IncludeFormA()
            .IncludeFormAContent()
            .IncludeFormAResearchAreaFiles()
            .IncludeFormAContractFiles()
            .SingleOrDefaultAsync(
                application => application.Id == applicationId,
                cancellationToken
            );
        // The code can be replaced between the two reads.
        if (
            application?.FormA is null
            || !cruiseApplicationsService.CheckSupervisorCode(application.SupervisorCode, code)
        )
            return TypedResults.NotFound();

        var form = await forms.Create(application.FormA);
        var initValues = await formContext.CreateFormAForSupervisor(application, cancellationToken);

        return TypedResults.Ok(
            new SupervisorReviewResponse(
                application.Number.ToString(CultureInfo.InvariantCulture),
                form,
                initValues
            )
        );
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> UpdateDecision(
        Guid applicationId,
        SupervisorDecisionRequest request,
        ApplicationDbContext dbContext,
        SupervisorInvitationService cruiseApplicationsService,
        CancellationToken cancellationToken
    )
    {
        var application = await dbContext.CruiseApplications.SingleOrDefaultAsync(
            application => application.Id == applicationId,
            cancellationToken
        );
        if (
            application is null
            || !cruiseApplicationsService.CheckSupervisorCode(
                application.SupervisorCode,
                request.Code
            )
        )
            return Error.ResourceNotFound().ToProblemHttpResult();

        var decisionResult = SupervisorDecisionService.Decide(application, request.Accept);
        if (decisionResult != SupervisorDecisionResult.Applied)
        {
            return decisionResult switch
            {
                SupervisorDecisionResult.RejectedByOffice => Error
                    .ForbiddenOperation("Biuro Armatora już wcześniej odrzuciło zgłoszenie.")
                    .ToProblemHttpResult(),
                SupervisorDecisionResult.AlreadyAnswered => Error
                    .ForbiddenOperation("Odpowiedź od przełożonego została już udzielona.")
                    .ToProblemHttpResult(),
                SupervisorDecisionResult.ReviewClosed => Error
                    .ForbiddenOperation(
                        "Biuro Armatora już rozpatrzyło zgłoszenie. Opinia przełożonego nie jest już potrzebna."
                    )
                    .ToProblemHttpResult(),
                _ => throw new InvalidOperationException(
                    $"Unexpected supervisor decision result: {decisionResult}"
                ),
            };
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> ResendInvitation(
        Guid applicationId,
        ApplicationDbContext dbContext,
        SupervisorInvitationService cruiseApplicationsService,
        CancellationToken cancellationToken
    )
    {
        var application = await dbContext
            .CruiseApplications.IncludeFormA()
            .SingleOrDefaultAsync(
                application => application.Id == applicationId,
                cancellationToken
            );
        if (application?.FormA is null)
            return Error.ResourceNotFound().ToProblemHttpResult();

        if (application.Status != CruiseApplicationStatus.WaitingForSupervisor)
            return Error
                .ForbiddenOperation("Zgłoszenie nie oczekuje już na odpowiedź przełożonego.")
                .ToProblemHttpResult();

        await cruiseApplicationsService.SendRequestToSupervisor(
            application,
            application.FormA.SupervisorEmail
        );
        return TypedResults.NoContent();
    }

    private static async Task<Results<Ok<RevisionResponse>, ProblemHttpResult>> UpdateEmail(
        Guid applicationId,
        SupervisorEmailUpdateRequest request,
        ApplicationDbContext dbContext,
        CurrentUserService currentUserService,
        IdentityService identityService,
        RandomGenerator randomGenerator,
        SupervisorInvitationService cruiseApplicationsService,
        CancellationToken cancellationToken
    )
    {
        var application = await dbContext
            .CruiseApplications.IncludeFormA()
            .SingleOrDefaultAsync(
                application => application.Id == applicationId,
                cancellationToken
            );
        if (
            application?.FormA is null
            || application.FormA.CruiseManagerId != currentUserService.GetId()
            || !await identityService.IsActiveWithAnyRole(
                application.FormA.CruiseManagerId,
                IdentityService.CruiseManagerRoleNames,
                cancellationToken
            )
        )
            return Error.ResourceNotFound().ToProblemHttpResult();

        if (application.Status != CruiseApplicationStatus.WaitingForSupervisor)
            return Error
                .ForbiddenOperation(
                    "Zgłoszenie nie czeka już na odpowiedź przełożonego, więc nie można zmienić jego adresu e-mail."
                )
                .ToProblemHttpResult();

        if (!application.RowVersion.Matches(request.Revision))
            return Revisions.StaleRevision();

        if (request.SupervisorEmail != application.FormA.SupervisorEmail)
        {
            application.FormA.SupervisorEmail = request.SupervisorEmail;
            application.SupervisorCode = randomGenerator.CreateSecureCodeBytes();
            await dbContext.SaveChangesAsync(cancellationToken);
            await cruiseApplicationsService.SendRequestToSupervisor(
                application,
                request.SupervisorEmail
            );
        }

        return TypedResults.Ok(new RevisionResponse(application.RowVersion.ToRevision()));
    }
}
