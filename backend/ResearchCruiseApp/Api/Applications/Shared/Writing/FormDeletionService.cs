using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications.Shared;

internal class FormDeletionService(
    CruiseEffectService effectsService,
    ApplicationDbContext dbContext
)
{
    public async Task DeleteFormA(FormA formA, CancellationToken cancellationToken)
    {
        await DeleteUnused(
            formA.Permissions,
            row =>
                row.FormsA.All(form => form.Id == formA.Id)
                && !row.FormsB.Any()
                && !row.FormsC.Any(),
            cancellationToken
        );
        formA.Permissions.Clear();

        dbContext.RemoveRange(formA.FormAResearchTasks);
        await DeleteUnused(
            formA.FormAResearchTasks.Select(join => join.ResearchTask),
            row =>
                row.FormAResearchTasks.All(join => join.FormA.Id == formA.Id)
                && !row.ResearchTasksEffects.Any(),
            cancellationToken
        );

        dbContext.RemoveRange(formA.FormAContracts);
        await DeleteUnused(
            formA.FormAContracts.Select(join => join.Contract),
            row => row.FormAContracts.All(join => join.FormA.Id == formA.Id) && !row.FormsC.Any(),
            cancellationToken
        );

        await DeleteUnused(
            formA.ResearchAreaDescriptions,
            row => row.FormsA.All(form => form.Id == formA.Id) && !row.FormsC.Any(),
            cancellationToken
        );
        formA.ResearchAreaDescriptions.Clear();

        dbContext.RemoveRange(formA.FormAUgUnits);

        dbContext.RemoveRange(formA.FormAGuestUnits);
        await DeleteUnused(
            formA.FormAGuestUnits.Select(join => join.GuestUnit),
            row =>
                row.FormAGuestUnits.All(join => join.FormA.Id == formA.Id)
                && !row.FormBGuestUnits.Any()
                && !row.FormCGuestUnits.Any(),
            cancellationToken
        );

        dbContext.RemoveRange(formA.FormAPublications);
        await DeleteUnused(
            formA.FormAPublications.Select(join => join.Publication),
            row =>
                row.FormAPublications.All(join => join.FormA.Id == formA.Id)
                && !row.UserPublications.Any(),
            cancellationToken
        );

        dbContext.RemoveRange(formA.FormASpubTasks);
        await DeleteUnused(
            formA.FormASpubTasks.Select(join => join.SpubTask),
            row => row.FormASpubTasks.All(join => join.FormA.Id == formA.Id) && !row.FormsC.Any(),
            cancellationToken
        );

        dbContext.FormsA.Remove(formA);
    }

    public async Task DeleteFormB(FormB formB, CancellationToken cancellationToken)
    {
        await DeleteUnused(
            formB.Permissions,
            row =>
                row.FormsB.All(form => form.Id == formB.Id)
                && !row.FormsA.Any()
                && !row.FormsC.Any(),
            cancellationToken
        );
        formB.Permissions.Clear();

        dbContext.RemoveRange(formB.FormBUgUnits);

        dbContext.RemoveRange(formB.FormBGuestUnits);
        await DeleteUnused(
            formB.FormBGuestUnits.Select(join => join.GuestUnit),
            row =>
                row.FormBGuestUnits.All(join => join.FormB.Id == formB.Id)
                && !row.FormAGuestUnits.Any()
                && !row.FormCGuestUnits.Any(),
            cancellationToken
        );

        await DeleteUnused(
            formB.CrewMembers,
            row => row.FormsB.All(form => form.Id == formB.Id),
            cancellationToken
        );
        formB.CrewMembers.Clear();

        dbContext.RemoveRange(formB.FormBShortResearchEquipments);
        dbContext.RemoveRange(formB.FormBLongResearchEquipments);
        dbContext.RemoveRange(formB.FormBResearchEquipments);
        await DeleteUnused(
            formB
                .FormBShortResearchEquipments.Select(join => join.ResearchEquipment)
                .Concat(formB.FormBLongResearchEquipments.Select(join => join.ResearchEquipment))
                .Concat(formB.FormBResearchEquipments.Select(join => join.ResearchEquipment)),
            row =>
                row.FormBShortResearchEquipments.All(join => join.FormB.Id == formB.Id)
                && row.FormBLongResearchEquipments.All(join => join.FormB.Id == formB.Id)
                && row.FormBResearchEquipments.All(join => join.FormB.Id == formB.Id)
                && !row.FormCShortResearchEquipments.Any()
                && !row.FormCLongResearchEquipments.Any()
                && !row.FormCResearchEquipments.Any(),
            cancellationToken
        );

        dbContext.RemoveRange(formB.FormBPorts);
        await DeleteUnused(
            formB.FormBPorts.Select(join => join.Port),
            row => row.FormBPorts.All(join => join.FormB.Id == formB.Id) && !row.FormCPorts.Any(),
            cancellationToken
        );

        await DeleteUnused(
            formB.CruiseDaysDetails,
            row => row.FormsB.All(form => form.Id == formB.Id) && !row.FormsC.Any(),
            cancellationToken
        );
        formB.CruiseDaysDetails.Clear();

        formB.ShipEquipments.Clear();
        dbContext.FormsB.Remove(formB);
    }

    public async Task DeleteFormC(FormC formC, CancellationToken cancellationToken)
    {
        await DeleteUnused(
            formC.Permissions,
            row =>
                row.FormsC.All(form => form.Id == formC.Id)
                && !row.FormsA.Any()
                && !row.FormsB.Any(),
            cancellationToken
        );
        formC.Permissions.Clear();

        dbContext.RemoveRange(formC.FormCUgUnits);

        dbContext.RemoveRange(formC.FormCGuestUnits);
        await DeleteUnused(
            formC.FormCGuestUnits.Select(join => join.GuestUnit),
            row =>
                row.FormCGuestUnits.All(join => join.FormC.Id == formC.Id)
                && !row.FormAGuestUnits.Any()
                && !row.FormBGuestUnits.Any(),
            cancellationToken
        );

        await effectsService.DeleteResearchTasksEffects(formC, cancellationToken);

        await DeleteUnused(
            formC.Contracts,
            row => row.FormsC.All(form => form.Id == formC.Id) && !row.FormAContracts.Any(),
            cancellationToken
        );
        formC.Contracts.Clear();

        await DeleteUnused(
            formC.ResearchAreaDescriptions,
            row => row.FormsC.All(form => form.Id == formC.Id) && !row.FormsA.Any(),
            cancellationToken
        );
        formC.ResearchAreaDescriptions.Clear();

        await DeleteUnused(
            formC.SpubTasks,
            row => row.FormsC.All(form => form.Id == formC.Id) && !row.FormASpubTasks.Any(),
            cancellationToken
        );
        formC.SpubTasks.Clear();

        dbContext.RemoveRange(formC.FormCShortResearchEquipments);
        dbContext.RemoveRange(formC.FormCLongResearchEquipments);
        dbContext.RemoveRange(formC.FormCResearchEquipments);
        await DeleteUnused(
            formC
                .FormCShortResearchEquipments.Select(join => join.ResearchEquipment)
                .Concat(formC.FormCLongResearchEquipments.Select(join => join.ResearchEquipment))
                .Concat(formC.FormCResearchEquipments.Select(join => join.ResearchEquipment)),
            row =>
                row.FormCShortResearchEquipments.All(join => join.FormC.Id == formC.Id)
                && row.FormCLongResearchEquipments.All(join => join.FormC.Id == formC.Id)
                && row.FormCResearchEquipments.All(join => join.FormC.Id == formC.Id)
                && !row.FormBShortResearchEquipments.Any()
                && !row.FormBLongResearchEquipments.Any()
                && !row.FormBResearchEquipments.Any(),
            cancellationToken
        );

        dbContext.RemoveRange(formC.FormCPorts);
        await DeleteUnused(
            formC.FormCPorts.Select(join => join.Port),
            row => row.FormCPorts.All(join => join.FormC.Id == formC.Id) && !row.FormBPorts.Any(),
            cancellationToken
        );

        await DeleteUnused(
            formC.CruiseDaysDetails,
            row => row.FormsC.All(form => form.Id == formC.Id) && !row.FormsB.Any(),
            cancellationToken
        );
        formC.CruiseDaysDetails.Clear();

        formC.ShipEquipments.Clear();
        dbContext.RemoveRange(formC.CollectedSamples);
        formC.CollectedSamples.Clear();
        dbContext.RemoveRange(formC.Photos);
        formC.Photos.Clear();
        dbContext.FormsC.Remove(formC);
    }

    // Forms can share these rows, so delete only the ones no other form or user still needs.
    private async Task DeleteUnused<T>(
        IEnumerable<T> rows,
        Expression<Func<T, bool>> isUnused,
        CancellationToken cancellationToken
    )
        where T : Entity
    {
        var candidates = rows.DistinctBy(row => row.Id).ToList();
        if (candidates.Count == 0)
            return;

        var ids = candidates.Select(row => row.Id).ToList();
        var unusedIds = await dbContext
            .Set<T>()
            .Where(row => ids.Contains(row.Id))
            .Where(isUnused)
            .Select(row => row.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.RemoveRange(candidates.Where(row => unusedIds.Contains(row.Id)));
    }
}
