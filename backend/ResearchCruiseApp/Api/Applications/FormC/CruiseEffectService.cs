using System.Diagnostics;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications;

internal class CruiseEffectService(
    ApplicationDbContext dbContext,
    UniqueFormFieldResolver formsFieldsService
)
{
    public async Task EvaluateEffects(
        CruiseApplication cruiseApplication,
        CancellationToken cancellationToken
    )
    {
        if (cruiseApplication.FormA is null)
            throw new ArgumentException(
                "CruiseApplication must have a FormA for its effects to be evaluated"
            );

        if (cruiseApplication.FormC is null)
            return;

        var cruiseManagerId = cruiseApplication.FormA.CruiseManagerId;
        var deputyManagerId = cruiseApplication.FormA.DeputyManagerId;

        foreach (var effect in cruiseApplication.FormC.ResearchTaskEffects)
        {
            var pointsForManagersTeam = GetPointsForManagersTeam(effect, cruiseApplication);

            await AddEvaluationForUser(
                effect,
                cruiseManagerId,
                pointsForManagersTeam[CruiseFunction.CruiseManager],
                cancellationToken
            );

            // Form A stores a missing deputy as Guid.Empty
            if (deputyManagerId == Guid.Empty)
                continue;

            await AddEvaluationForUser(
                effect,
                deputyManagerId,
                pointsForManagersTeam[CruiseFunction.DeputyManager],
                cancellationToken
            );
        }
    }

    public async Task DeleteResearchTasksEffects(FormC formC, CancellationToken cancellationToken)
    {
        if (formC.ResearchTaskEffects.Count == 0)
            return;

        var researchTaskIds = formC
            .ResearchTaskEffects.Select(effect => effect.ResearchTask.Id)
            .Distinct()
            .ToList();
        var deletableResearchTaskIds = await dbContext
            .ResearchTasks.AsNoTracking()
            .Where(task =>
                researchTaskIds.Contains(task.Id)
                && !task.FormAResearchTasks.Any()
                && task.ResearchTasksEffects.Any(effect => effect.FormC.Id == formC.Id)
                && !task.ResearchTasksEffects.Any(effect => effect.FormC.Id != formC.Id)
            )
            .Select(task => task.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (var researchTaskEffect in formC.ResearchTaskEffects)
        {
            dbContext.ResearchTaskEffects.Remove(researchTaskEffect);
            dbContext.UserEffects.RemoveRange(researchTaskEffect.UserEffects);
        }

        foreach (
            var researchTask in formC
                .ResearchTaskEffects.Select(effect => effect.ResearchTask)
                .DistinctBy(task => task.Id)
        )
        {
            if (deletableResearchTaskIds.Contains(researchTask.Id))
                dbContext.ResearchTasks.Remove(researchTask);
        }
    }

    public async Task AddResearchTasksEffects(
        FormC formC,
        List<ResearchTaskEffectFields> researchTaskEffects,
        CancellationToken cancellationToken
    )
    {
        var alreadyAddedResearchTasks = new HashSet<ResearchTask>();

        foreach (var effectFields in researchTaskEffects)
        {
            var researchTask = await formsFieldsService.GetUniqueResearchTask(
                effectFields,
                alreadyAddedResearchTasks,
                cancellationToken
            );
            alreadyAddedResearchTasks.Add(researchTask);

            var researchTaskEffect = new ResearchTaskEffect
            {
                ResearchTask = researchTask,
                Done = effectFields.Done,
                PublicationMinisterialPoints = effectFields.PublicationMinisterialPoints,
                ManagerConditionMet = effectFields.ManagerConditionMet,
                DeputyConditionMet = effectFields.DeputyConditionMet,
            };
            formC.ResearchTaskEffects.Add(researchTaskEffect);
        }
    }

    private static Dictionary<CruiseFunction, int> GetPointsForManagersTeam(
        ResearchTaskEffect effect,
        CruiseApplication cruiseApplication
    )
    {
        var managerPoints = 0;
        var deputyPoints = 0;

        if (!effect.Done.ToBool())
        {
            return new Dictionary<CruiseFunction, int>
            {
                { CruiseFunction.CruiseManager, managerPoints },
                { CruiseFunction.DeputyManager, deputyPoints },
            };
        }

        var managerConditionMet = effect.ManagerConditionMet.ToBool();
        var deputyConditionMet = effect.DeputyConditionMet.ToBool();

        switch (effect.ResearchTask.Type)
        {
            case ResearchTaskType.BachelorThesis:
                managerPoints = managerConditionMet
                    ? EvaluationConstants.PointsForBachelorThesisEffect
                    : 0;
                deputyPoints = deputyConditionMet
                    ? EvaluationConstants.PointsForBachelorThesisEffect
                    : 0;
                break;

            case ResearchTaskType.MasterThesis:
                managerPoints = managerConditionMet
                    ? EvaluationConstants.PointsForMasterThesisEffect
                    : 0;
                deputyPoints = deputyConditionMet
                    ? EvaluationConstants.PointsForMasterThesisEffect
                    : 0;
                break;

            case ResearchTaskType.DoctoralThesis:
                managerPoints = managerConditionMet
                    ? EvaluationConstants.PointsForDoctoralThesisEffect
                    : 0;
                deputyPoints = deputyConditionMet
                    ? EvaluationConstants.PointsForDoctoralThesisEffect
                    : 0;
                break;

            case ResearchTaskType.ProjectPreparation:
                var supplementaryConditionMet = CheckSupplementaryCondition(effect);
                managerPoints =
                    supplementaryConditionMet || managerConditionMet
                        ? EvaluationConstants.PointsForProjectPreparationEffect
                        : 0;
                deputyPoints = supplementaryConditionMet
                    ? EvaluationConstants.PointsForProjectPreparationEffect
                    : 0;
                break;

            case ResearchTaskType.DomesticProject:
            case ResearchTaskType.ForeignProject:
            case ResearchTaskType.InternalUgProject:
            case ResearchTaskType.OtherProject:
            case ResearchTaskType.OwnResearchTask:
                var publicationMinisterialPoints = string.IsNullOrEmpty(
                    effect.PublicationMinisterialPoints
                )
                    ? 0
                    : int.Parse(effect.PublicationMinisterialPoints, CultureInfo.InvariantCulture);
                managerPoints = publicationMinisterialPoints / 2;
                deputyPoints = publicationMinisterialPoints / 2;
                break;

            case ResearchTaskType.OtherResearchTask:
                var evaluationBeforeCruise = GetResearchTaskEvaluationBeforeCruise(
                    effect,
                    cruiseApplication
                );
                managerPoints = evaluationBeforeCruise;
                deputyPoints = evaluationBeforeCruise;
                break;
        }

        return new Dictionary<CruiseFunction, int>
        {
            { CruiseFunction.CruiseManager, managerPoints },
            { CruiseFunction.DeputyManager, deputyPoints },
        };
    }

    private static bool CheckSupplementaryCondition(ResearchTaskEffect effect)
    {
        switch (effect.ResearchTask.Type)
        {
            case ResearchTaskType.ProjectPreparation:
                int? publicationPoints = string.IsNullOrEmpty(effect.PublicationMinisterialPoints)
                    ? null
                    : int.Parse(effect.PublicationMinisterialPoints, CultureInfo.InvariantCulture);
                return publicationPoints
                    >= EvaluationConstants.ProjectPreparationPublicationMinisterialPointsThreshold;

            default:
                return false;
        }
    }

    private static int GetResearchTaskEvaluationBeforeCruise(
        ResearchTaskEffect effect,
        CruiseApplication cruiseApplication
    )
    {
        Debug.Assert(cruiseApplication.FormA is not null);

        return cruiseApplication
            .FormA.FormAResearchTasks.Where(formAResearchTask =>
                formAResearchTask.ResearchTask.Id == effect.ResearchTask.Id
            )
            .Select(formAResearchTask => formAResearchTask.Points)
            .SingleOrDefault();
    }

    private Task<EntityEntry<UserEffect>> AddEvaluationForUser(
        ResearchTaskEffect effect,
        Guid userId,
        int points,
        CancellationToken cancellationToken
    )
    {
        var userEffect = new UserEffect
        {
            UserId = userId,
            Effect = effect,
            Points = points,
        };

        return dbContext.UserEffects.AddAsync(userEffect, cancellationToken).AsTask();
    }
}
