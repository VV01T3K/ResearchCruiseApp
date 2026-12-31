using System.Diagnostics;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications.Shared;

internal class ApplicationScoringService(ApplicationDbContext dbContext)
{
    public async Task Evaluate(
        CruiseApplication cruiseApplication,
        bool isDraft,
        CancellationToken cancellationToken
    )
    {
        if (cruiseApplication.FormA is null)
            return;

        EvaluateResearchTasks(cruiseApplication);
        EvaluateContracts(cruiseApplication);
        EvaluateUgUnits(cruiseApplication);
        EvaluatePublications(cruiseApplication);
        EvaluateSpubTasks(cruiseApplication);

        if (!isDraft)
            await EvaluateEffects(cruiseApplication, cancellationToken);
    }

    public long GetPointsSum(CruiseApplication cruiseApplication)
    {
        var formA = cruiseApplication.FormA;
        if (formA is null)
            return 0;

        var researchTaskPoints = formA.FormAResearchTasks.Sum(formAResearchTask =>
            (long)formAResearchTask.Points
        );
        var contractsPoints = formA.FormAContracts.Sum(formAContract => (long)formAContract.Points);
        var publicationsPoints = formA.FormAPublications.Sum(formAPublication =>
            (long)formAPublication.Points
        );
        var spubTasksPoints = formA.FormASpubTasks.Sum(formASpubTask => (long)formASpubTask.Points);

        return GetPointsSum(
            formA.UgUnitsPoints,
            researchTaskPoints + contractsPoints + publicationsPoints + spubTasksPoints
        );
    }

    // Without Form A there are no stored UG unit points.
    public static long GetPointsSum(string? ugUnitsPoints, long otherPoints) =>
        ugUnitsPoints is null
            ? 0
            : int.Parse(ugUnitsPoints, CultureInfo.InvariantCulture) + otherPoints;

    private static void EvaluateResearchTasks(CruiseApplication cruiseApplication)
    {
        Debug.Assert(cruiseApplication.FormA is not null);

        foreach (var formAResearchTask in cruiseApplication.FormA.FormAResearchTasks)
        {
            var researchTask = formAResearchTask.ResearchTask;

            formAResearchTask.Points = researchTask.Type switch
            {
                ResearchTaskType.BachelorThesis =>
                    EvaluationConstants.PointsForBachelorThesisResearchTask,

                ResearchTaskType.MasterThesis =>
                    EvaluationConstants.PointsForMasterThesisResearchTask,

                ResearchTaskType.DoctoralThesis =>
                    EvaluationConstants.PointsForDoctoralThesisResearchTask,

                ResearchTaskType.ProjectPreparation => researchTask.FinancingApproved?.ToBool()
                ?? false
                    ? EvaluationConstants.PointsForProjectPreparationWithFinancing
                    : EvaluationConstants.PointsForProjectPreparationWithoutFinancing,

                ResearchTaskType.DomesticProject
                    when !string.IsNullOrEmpty(researchTask.FinancingAmount) =>
                    EvaluationConstants.PointsPerDivisionForDomesticProject
                        * (int)(
                            double.Parse(researchTask.FinancingAmount, CultureInfo.InvariantCulture)
                            / EvaluationConstants.DomesticProjectDivision
                        ),

                ResearchTaskType.ForeignProject
                    when !string.IsNullOrEmpty(researchTask.FinancingAmount) =>
                    EvaluationConstants.PointsPerDivisionForForeignProject
                        * (int)(
                            double.Parse(researchTask.FinancingAmount, CultureInfo.InvariantCulture)
                            / EvaluationConstants.ForeignProjectDivision
                        ),

                ResearchTaskType.InternalUgProject =>
                    EvaluationConstants.PointsForInternalUgProject,

                ResearchTaskType.OwnResearchTask => EvaluationConstants.PointsForOwnResearchTask,

                _ => 0,
            };
        }
    }

    private static void EvaluateContracts(CruiseApplication cruiseApplication)
    {
        Debug.Assert(cruiseApplication.FormA is not null);

        foreach (var formAContract in cruiseApplication.FormA.FormAContracts)
        {
            var contract = formAContract.Contract;

            if (contract.Category == ContractCategory.Domestic)
                formAContract.Points = EvaluationConstants.PointsForDomesticContract;
            if (contract.Category == ContractCategory.International)
                formAContract.Points = EvaluationConstants.PointsForInternationalContract;
        }
    }

    private static void EvaluateUgUnits(CruiseApplication cruiseApplication)
    {
        Debug.Assert(cruiseApplication.FormA is not null);

        var notEmptyTeamsCount = cruiseApplication.FormA.FormAUgUnits.Count(formAUgUnit =>
            uint.Parse(formAUgUnit.NoOfEmployees, CultureInfo.InvariantCulture) > 0
            || uint.Parse(formAUgUnit.NoOfStudents, CultureInfo.InvariantCulture) > 0
        );

        cruiseApplication.FormA.UgUnitsPoints = notEmptyTeamsCount switch
        {
            >= 3 => EvaluationConstants.PointsFor3OrMoreUgUnits.ToString(
                CultureInfo.InvariantCulture
            ),
            2 => EvaluationConstants.PointsFor2UgUnits.ToString(CultureInfo.InvariantCulture),
            _ => 0.ToString(CultureInfo.InvariantCulture),
        };
    }

    private static void EvaluatePublications(CruiseApplication cruiseApplication)
    {
        Debug.Assert(cruiseApplication.FormA is not null);

        foreach (var formAPublication in cruiseApplication.FormA.FormAPublications)
        {
            var publication = formAPublication.Publication;

            double ministerialPointsRatio = 0;
            if (publication.Category == PublicationCategory.Subject)
                ministerialPointsRatio =
                    EvaluationConstants.MinisterialPointsRatioForSubjectPublication;
            if (publication.Category == PublicationCategory.Postscript)
                ministerialPointsRatio =
                    EvaluationConstants.MinisterialPointsRatioForPostscriptPublication;

            var ministerialPoints = string.IsNullOrEmpty(publication.MinisterialPoints)
                ? 0
                : int.Parse(publication.MinisterialPoints, CultureInfo.InvariantCulture);
            formAPublication.Points = (int)(ministerialPoints * ministerialPointsRatio);
        }
    }

    private static void EvaluateSpubTasks(CruiseApplication cruiseApplication)
    {
        Debug.Assert(cruiseApplication.FormA is not null);

        foreach (var formASpubTask in cruiseApplication.FormA.FormASpubTasks)
        {
            formASpubTask.Points = EvaluationConstants.PointsForSpubTask;
        }
    }

    private async Task EvaluateEffects(
        CruiseApplication cruiseApplication,
        CancellationToken cancellationToken
    )
    {
        cruiseApplication.EffectsPoints = await dbContext
            .UserEffects.Where(userEffect =>
                userEffect.UserId == cruiseApplication.FormA!.CruiseManagerId
                && userEffect.Effect.FormC.CruiseApplication != null
            )
            .Select(userEffect => userEffect.Points)
            .SumAsync(cancellationToken);
    }
}
