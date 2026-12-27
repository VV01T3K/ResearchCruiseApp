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
        await DeletePermissions(formA, cancellationToken);
        await DeleteFormAResearchTasks(formA, cancellationToken);
        await DeleteFormAContracts(formA, cancellationToken);
        await DeleteFormAResearchAreaDescriptions(formA, cancellationToken);
        DeleteFormAUgUnits(formA);
        await DeleteFormAGuestUnits(formA, cancellationToken);
        await DeleteFormAPublications(formA, cancellationToken);
        await DeleteFormASpubTasks(formA, cancellationToken);

        dbContext.FormsA.Remove(formA);
    }

    public async Task DeleteFormB(FormB formB, CancellationToken cancellationToken)
    {
        await DeletePermissions(formB, cancellationToken);
        DeleteFormBUgUnits(formB);
        await DeleteFormBGuestUnits(formB, cancellationToken);
        await DeleteCrewMembers(formB, cancellationToken);
        await DeleteFormBResearchEquipments(formB, cancellationToken);
        await DeletePorts(formB, cancellationToken);
        await DeleteCruiseDaysDetails(formB, cancellationToken);
        RemoveShipEquipments(formB);

        dbContext.FormsB.Remove(formB);
    }

    public async Task DeleteFormC(FormC formC, CancellationToken cancellationToken)
    {
        await DeletePermissions(formC, cancellationToken);
        DeleteFormCUgUnits(formC);
        await DeleteFormCGuestUnits(formC, cancellationToken);
        await effectsService.DeleteResearchTasksEffects(formC, cancellationToken);
        await DeleteContracts(formC, cancellationToken);
        await DeleteFormCResearchAreaDescriptions(formC, cancellationToken);
        await DeleteSpubTasks(formC, cancellationToken);
        await DeleteFormCResearchEquipments(formC, cancellationToken);
        await DeletePorts(formC, cancellationToken);
        await DeleteCruiseDaysDetails(formC, cancellationToken);
        RemoveShipEquipments(formC);
        DeleteCollectedSamples(formC);
        DeletePhotos(formC);

        dbContext.FormsC.Remove(formC);
    }

    private async Task DeletePermissions(FormA formA, CancellationToken cancellationToken)
    {
        if (formA.Permissions.Count == 0)
            return;

        var ids = formA.Permissions.Select(permission => permission.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .Permissions.AsNoTracking()
            .Where(permission =>
                ids.Contains(permission.Id)
                && permission.FormsA.Count == 1
                && !permission.FormsB.Any()
                && !permission.FormsC.Any()
            )
            .Select(permission => permission.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (var permission in formA.Permissions.DistinctBy(permission => permission.Id))
        {
            if (deletableIds.Contains(permission.Id))
                dbContext.Permissions.Remove(permission);
        }

        formA.Permissions.Clear();
    }

    private async Task DeleteFormAResearchTasks(FormA formA, CancellationToken cancellationToken)
    {
        if (formA.FormAResearchTasks.Count == 0)
            return;

        var ids = formA.FormAResearchTasks.Select(join => join.ResearchTask.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .ResearchTasks.AsNoTracking()
            .Where(task =>
                ids.Contains(task.Id)
                && task.FormAResearchTasks.Any(join => join.FormA.Id == formA.Id)
                && !task.FormAResearchTasks.Any(join => join.FormA.Id != formA.Id)
                && !task.ResearchTasksEffects.Any()
            )
            .Select(task => task.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.FormAResearchTasks.RemoveRange(formA.FormAResearchTasks);

        foreach (
            var researchTask in formA
                .FormAResearchTasks.Select(join => join.ResearchTask)
                .DistinctBy(task => task.Id)
        )
        {
            if (deletableIds.Contains(researchTask.Id))
                dbContext.ResearchTasks.Remove(researchTask);
        }
    }

    private async Task DeleteFormAContracts(FormA formA, CancellationToken cancellationToken)
    {
        if (formA.FormAContracts.Count == 0)
            return;

        var ids = formA.FormAContracts.Select(join => join.Contract.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .Contracts.AsNoTracking()
            .Where(contract =>
                ids.Contains(contract.Id)
                && contract.FormAContracts.Any(join => join.FormA.Id == formA.Id)
                && !contract.FormAContracts.Any(join => join.FormA.Id != formA.Id)
                && !contract.FormsC.Any()
            )
            .Select(contract => contract.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.Set<FormAContract>().RemoveRange(formA.FormAContracts);

        foreach (
            var contract in formA
                .FormAContracts.Select(join => join.Contract)
                .DistinctBy(contract => contract.Id)
        )
        {
            if (deletableIds.Contains(contract.Id))
                dbContext.Contracts.Remove(contract);
        }
    }

    private async Task DeleteFormAResearchAreaDescriptions(
        FormA formA,
        CancellationToken cancellationToken
    )
    {
        if (formA.ResearchAreaDescriptions.Count == 0)
            return;

        var ids = formA
            .ResearchAreaDescriptions.Select(description => description.Id)
            .Distinct()
            .ToList();
        var deletableIds = await dbContext
            .ResearchAreaDescriptions.AsNoTracking()
            .Where(description =>
                ids.Contains(description.Id)
                && description.FormsA.Count == 1
                && !description.FormsC.Any()
            )
            .Select(description => description.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (
            var description in formA.ResearchAreaDescriptions.DistinctBy(description =>
                description.Id
            )
        )
        {
            if (deletableIds.Contains(description.Id))
                dbContext.ResearchAreaDescriptions.Remove(description);
        }

        formA.ResearchAreaDescriptions.Clear();
    }

    private void DeleteFormAUgUnits(FormA formA)
    {
        dbContext.FormAUgUnits.RemoveRange(formA.FormAUgUnits);
    }

    private async Task DeleteFormAGuestUnits(FormA formA, CancellationToken cancellationToken)
    {
        if (formA.FormAGuestUnits.Count == 0)
            return;

        var ids = formA.FormAGuestUnits.Select(join => join.GuestUnit.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .GuestUnits.AsNoTracking()
            .Where(guestUnit =>
                ids.Contains(guestUnit.Id)
                && guestUnit.FormAGuestUnits.Any(join => join.FormA.Id == formA.Id)
                && !guestUnit.FormAGuestUnits.Any(join => join.FormA.Id != formA.Id)
                && !guestUnit.FormBGuestUnits.Any()
                && !guestUnit.FormCGuestUnits.Any()
            )
            .Select(guestUnit => guestUnit.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.FormAGuestUnits.RemoveRange(formA.FormAGuestUnits);

        foreach (
            var guestUnit in formA
                .FormAGuestUnits.Select(join => join.GuestUnit)
                .DistinctBy(unit => unit.Id)
        )
        {
            if (deletableIds.Contains(guestUnit.Id))
                dbContext.GuestUnits.Remove(guestUnit);
        }
    }

    private async Task DeleteFormAPublications(FormA formA, CancellationToken cancellationToken)
    {
        if (formA.FormAPublications.Count == 0)
            return;

        var ids = formA.FormAPublications.Select(join => join.Publication.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .Publications.AsNoTracking()
            .Where(publication =>
                ids.Contains(publication.Id)
                && publication.FormAPublications.Any(join => join.FormA.Id == formA.Id)
                && !publication.FormAPublications.Any(join => join.FormA.Id != formA.Id)
                && !publication.UserPublications.Any()
            )
            .Select(publication => publication.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.FormAPublications.RemoveRange(formA.FormAPublications);

        foreach (
            var publication in formA
                .FormAPublications.Select(join => join.Publication)
                .DistinctBy(publication => publication.Id)
        )
        {
            if (deletableIds.Contains(publication.Id))
                dbContext.Publications.Remove(publication);
        }
    }

    private async Task DeleteFormASpubTasks(FormA formA, CancellationToken cancellationToken)
    {
        if (formA.FormASpubTasks.Count == 0)
            return;

        var ids = formA.FormASpubTasks.Select(join => join.SpubTask.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .SpubTasks.AsNoTracking()
            .Where(spubTask =>
                ids.Contains(spubTask.Id)
                && spubTask.FormASpubTasks.Any(join => join.FormA.Id == formA.Id)
                && !spubTask.FormASpubTasks.Any(join => join.FormA.Id != formA.Id)
                && !spubTask.FormsC.Any()
            )
            .Select(spubTask => spubTask.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.FormASpubTasks.RemoveRange(formA.FormASpubTasks);

        foreach (
            var spubTask in formA
                .FormASpubTasks.Select(join => join.SpubTask)
                .DistinctBy(task => task.Id)
        )
        {
            if (deletableIds.Contains(spubTask.Id))
                dbContext.SpubTasks.Remove(spubTask);
        }
    }

    private async Task DeletePermissions(FormB formB, CancellationToken cancellationToken)
    {
        if (formB.Permissions.Count == 0)
            return;

        var ids = formB.Permissions.Select(permission => permission.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .Permissions.AsNoTracking()
            .Where(permission =>
                ids.Contains(permission.Id)
                && !permission.FormsA.Any()
                && permission.FormsB.Count == 1
                && !permission.FormsC.Any()
            )
            .Select(permission => permission.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (var permission in formB.Permissions.DistinctBy(permission => permission.Id))
        {
            if (deletableIds.Contains(permission.Id))
                dbContext.Permissions.Remove(permission);
        }

        formB.Permissions.Clear();
    }

    private void DeleteFormBUgUnits(FormB formB)
    {
        dbContext.FormBUgUnits.RemoveRange(formB.FormBUgUnits);
    }

    private async Task DeleteFormBGuestUnits(FormB formB, CancellationToken cancellationToken)
    {
        if (formB.FormBGuestUnits.Count == 0)
            return;

        var ids = formB.FormBGuestUnits.Select(join => join.GuestUnit.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .GuestUnits.AsNoTracking()
            .Where(guestUnit =>
                ids.Contains(guestUnit.Id)
                && !guestUnit.FormAGuestUnits.Any()
                && guestUnit.FormBGuestUnits.Any(join => join.FormB.Id == formB.Id)
                && !guestUnit.FormBGuestUnits.Any(join => join.FormB.Id != formB.Id)
                && !guestUnit.FormCGuestUnits.Any()
            )
            .Select(guestUnit => guestUnit.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.FormBGuestUnits.RemoveRange(formB.FormBGuestUnits);

        foreach (
            var guestUnit in formB
                .FormBGuestUnits.Select(join => join.GuestUnit)
                .DistinctBy(unit => unit.Id)
        )
        {
            if (deletableIds.Contains(guestUnit.Id))
                dbContext.GuestUnits.Remove(guestUnit);
        }
    }

    private async Task DeleteCrewMembers(FormB formB, CancellationToken cancellationToken)
    {
        if (formB.CrewMembers.Count == 0)
            return;

        var ids = formB.CrewMembers.Select(member => member.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .CrewMembers.AsNoTracking()
            .Where(member =>
                ids.Contains(member.Id)
                && member.FormsB.Any(form => form.Id == formB.Id)
                && !member.FormsB.Any(form => form.Id != formB.Id)
            )
            .Select(member => member.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (var crewMember in formB.CrewMembers.DistinctBy(member => member.Id))
        {
            if (deletableIds.Contains(crewMember.Id))
                dbContext.CrewMembers.Remove(crewMember);
        }

        formB.CrewMembers.Clear();
    }

    private async Task DeleteFormBResearchEquipments(
        FormB formB,
        CancellationToken cancellationToken
    )
    {
        var equipments = formB
            .FormBShortResearchEquipments.Select(join => join.ResearchEquipment)
            .Concat(formB.FormBLongResearchEquipments.Select(join => join.ResearchEquipment))
            .Concat(formB.FormBResearchEquipments.Select(join => join.ResearchEquipment))
            .DistinctBy(equipment => equipment.Id)
            .ToList();
        if (equipments.Count == 0)
            return;

        var ids = equipments.Select(equipment => equipment.Id).ToList();
        var deletableIds = await dbContext
            .ResearchEquipments.AsNoTracking()
            .Where(equipment =>
                ids.Contains(equipment.Id)
                && !equipment.FormCShortResearchEquipments.Any()
                && !equipment.FormCLongResearchEquipments.Any()
                && !equipment.FormCResearchEquipments.Any()
                && (
                    equipment.FormBShortResearchEquipments.Any(join => join.FormB.Id == formB.Id)
                    || equipment.FormBLongResearchEquipments.Any(join => join.FormB.Id == formB.Id)
                    || equipment.FormBResearchEquipments.Any(join => join.FormB.Id == formB.Id)
                )
                && !equipment.FormBShortResearchEquipments.Any(join => join.FormB.Id != formB.Id)
                && !equipment.FormBLongResearchEquipments.Any(join => join.FormB.Id != formB.Id)
                && !equipment.FormBResearchEquipments.Any(join => join.FormB.Id != formB.Id)
            )
            .Select(equipment => equipment.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.FormBShortResearchEquipments.RemoveRange(formB.FormBShortResearchEquipments);
        dbContext.FormBLongResearchEquipments.RemoveRange(formB.FormBLongResearchEquipments);
        dbContext.FormBResearchEquipments.RemoveRange(formB.FormBResearchEquipments);

        foreach (var equipment in equipments)
        {
            if (deletableIds.Contains(equipment.Id))
                dbContext.ResearchEquipments.Remove(equipment);
        }
    }

    private async Task DeletePorts(FormB formB, CancellationToken cancellationToken)
    {
        if (formB.FormBPorts.Count == 0)
            return;

        var ids = formB.FormBPorts.Select(join => join.Port.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .Ports.AsNoTracking()
            .Where(port =>
                ids.Contains(port.Id)
                && !port.FormCPorts.Any()
                && port.FormBPorts.Any(join => join.FormB.Id == formB.Id)
                && !port.FormBPorts.Any(join => join.FormB.Id != formB.Id)
            )
            .Select(port => port.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.FormBPorts.RemoveRange(formB.FormBPorts);

        foreach (var port in formB.FormBPorts.Select(join => join.Port).DistinctBy(port => port.Id))
        {
            if (deletableIds.Contains(port.Id))
                dbContext.Ports.Remove(port);
        }
    }

    private async Task DeleteCruiseDaysDetails(FormB formB, CancellationToken cancellationToken)
    {
        if (formB.CruiseDaysDetails.Count == 0)
            return;

        var ids = formB.CruiseDaysDetails.Select(details => details.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .CruiseDaysDetails.AsNoTracking()
            .Where(details =>
                ids.Contains(details.Id)
                && !details.FormsC.Any()
                && details.FormsB.Any(form => form.Id == formB.Id)
                && !details.FormsB.Any(form => form.Id != formB.Id)
            )
            .Select(details => details.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (var cruiseDayDetails in formB.CruiseDaysDetails.DistinctBy(details => details.Id))
        {
            if (deletableIds.Contains(cruiseDayDetails.Id))
                dbContext.CruiseDaysDetails.Remove(cruiseDayDetails);
        }

        formB.CruiseDaysDetails.Clear();
    }

    private static void RemoveShipEquipments(FormB formB)
    {
        formB.ShipEquipments.Clear();
    }

    private async Task DeletePermissions(FormC formC, CancellationToken cancellationToken)
    {
        if (formC.Permissions.Count == 0)
            return;

        var ids = formC.Permissions.Select(permission => permission.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .Permissions.AsNoTracking()
            .Where(permission =>
                ids.Contains(permission.Id)
                && !permission.FormsA.Any()
                && !permission.FormsB.Any()
                && permission.FormsC.Count == 1
            )
            .Select(permission => permission.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (var permission in formC.Permissions.DistinctBy(permission => permission.Id))
        {
            if (deletableIds.Contains(permission.Id))
                dbContext.Permissions.Remove(permission);
        }

        formC.Permissions.Clear();
    }

    private void DeleteFormCUgUnits(FormC formC)
    {
        dbContext.FormCUgUnits.RemoveRange(formC.FormCUgUnits);
    }

    private async Task DeleteFormCGuestUnits(FormC formC, CancellationToken cancellationToken)
    {
        if (formC.FormCGuestUnits.Count == 0)
            return;

        var ids = formC.FormCGuestUnits.Select(join => join.GuestUnit.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .GuestUnits.AsNoTracking()
            .Where(guestUnit =>
                ids.Contains(guestUnit.Id)
                && !guestUnit.FormAGuestUnits.Any()
                && !guestUnit.FormBGuestUnits.Any()
                && guestUnit.FormCGuestUnits.Any(join => join.FormC.Id == formC.Id)
                && !guestUnit.FormCGuestUnits.Any(join => join.FormC.Id != formC.Id)
            )
            .Select(guestUnit => guestUnit.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.FormGuestUnits.RemoveRange(formC.FormCGuestUnits);

        foreach (
            var guestUnit in formC
                .FormCGuestUnits.Select(join => join.GuestUnit)
                .DistinctBy(unit => unit.Id)
        )
        {
            if (deletableIds.Contains(guestUnit.Id))
                dbContext.GuestUnits.Remove(guestUnit);
        }
    }

    private async Task DeleteContracts(FormC formC, CancellationToken cancellationToken)
    {
        if (formC.Contracts.Count == 0)
            return;

        var ids = formC.Contracts.Select(contract => contract.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .Contracts.AsNoTracking()
            .Where(contract =>
                ids.Contains(contract.Id)
                && !contract.FormAContracts.Any()
                && contract.FormsC.Any(form => form.Id == formC.Id)
                && !contract.FormsC.Any(form => form.Id != formC.Id)
            )
            .Select(contract => contract.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (var contract in formC.Contracts.DistinctBy(contract => contract.Id))
        {
            if (deletableIds.Contains(contract.Id))
                dbContext.Contracts.Remove(contract);
        }

        formC.Contracts.Clear();
    }

    private async Task DeleteFormCResearchAreaDescriptions(
        FormC formC,
        CancellationToken cancellationToken
    )
    {
        if (formC.ResearchAreaDescriptions.Count == 0)
            return;

        var ids = formC
            .ResearchAreaDescriptions.Select(description => description.Id)
            .Distinct()
            .ToList();
        var deletableIds = await dbContext
            .ResearchAreaDescriptions.AsNoTracking()
            .Where(description =>
                ids.Contains(description.Id)
                && description.FormsC.Count == 1
                && !description.FormsA.Any()
            )
            .Select(description => description.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (
            var description in formC.ResearchAreaDescriptions.DistinctBy(description =>
                description.Id
            )
        )
        {
            if (deletableIds.Contains(description.Id))
                dbContext.ResearchAreaDescriptions.Remove(description);
        }

        formC.ResearchAreaDescriptions.Clear();
    }

    private async Task DeleteSpubTasks(FormC formC, CancellationToken cancellationToken)
    {
        if (formC.SpubTasks.Count == 0)
            return;

        var ids = formC.SpubTasks.Select(spubTask => spubTask.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .SpubTasks.AsNoTracking()
            .Where(spubTask =>
                ids.Contains(spubTask.Id)
                && !spubTask.FormASpubTasks.Any()
                && spubTask.FormsC.Any(form => form.Id == formC.Id)
                && !spubTask.FormsC.Any(form => form.Id != formC.Id)
            )
            .Select(spubTask => spubTask.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (var spubTask in formC.SpubTasks.DistinctBy(task => task.Id))
        {
            if (deletableIds.Contains(spubTask.Id))
                dbContext.SpubTasks.Remove(spubTask);
        }

        formC.SpubTasks.Clear();
    }

    private async Task DeleteFormCResearchEquipments(
        FormC formC,
        CancellationToken cancellationToken
    )
    {
        var equipments = formC
            .FormCShortResearchEquipments.Select(join => join.ResearchEquipment)
            .Concat(formC.FormCLongResearchEquipments.Select(join => join.ResearchEquipment))
            .Concat(formC.FormCResearchEquipments.Select(join => join.ResearchEquipment))
            .DistinctBy(equipment => equipment.Id)
            .ToList();
        if (equipments.Count == 0)
            return;

        var ids = equipments.Select(equipment => equipment.Id).ToList();
        var deletableIds = await dbContext
            .ResearchEquipments.AsNoTracking()
            .Where(equipment =>
                ids.Contains(equipment.Id)
                && !equipment.FormBShortResearchEquipments.Any()
                && !equipment.FormBLongResearchEquipments.Any()
                && !equipment.FormBResearchEquipments.Any()
                && (
                    equipment.FormCShortResearchEquipments.Any(join => join.FormC.Id == formC.Id)
                    || equipment.FormCLongResearchEquipments.Any(join => join.FormC.Id == formC.Id)
                    || equipment.FormCResearchEquipments.Any(join => join.FormC.Id == formC.Id)
                )
                && !equipment.FormCShortResearchEquipments.Any(join => join.FormC.Id != formC.Id)
                && !equipment.FormCLongResearchEquipments.Any(join => join.FormC.Id != formC.Id)
                && !equipment.FormCResearchEquipments.Any(join => join.FormC.Id != formC.Id)
            )
            .Select(equipment => equipment.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.FormCShortResearchEquipments.RemoveRange(formC.FormCShortResearchEquipments);
        dbContext.FormCLongResearchEquipments.RemoveRange(formC.FormCLongResearchEquipments);
        dbContext.FormCResearchEquipments.RemoveRange(formC.FormCResearchEquipments);

        foreach (var equipment in equipments)
        {
            if (deletableIds.Contains(equipment.Id))
                dbContext.ResearchEquipments.Remove(equipment);
        }
    }

    private async Task DeletePorts(FormC formC, CancellationToken cancellationToken)
    {
        if (formC.FormCPorts.Count == 0)
            return;

        var ids = formC.FormCPorts.Select(join => join.Port.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .Ports.AsNoTracking()
            .Where(port =>
                ids.Contains(port.Id)
                && !port.FormBPorts.Any()
                && port.FormCPorts.Any(join => join.FormC.Id == formC.Id)
                && !port.FormCPorts.Any(join => join.FormC.Id != formC.Id)
            )
            .Select(port => port.Id)
            .ToHashSetAsync(cancellationToken);

        dbContext.FormCPorts.RemoveRange(formC.FormCPorts);

        foreach (var port in formC.FormCPorts.Select(join => join.Port).DistinctBy(port => port.Id))
        {
            if (deletableIds.Contains(port.Id))
                dbContext.Ports.Remove(port);
        }
    }

    private async Task DeleteCruiseDaysDetails(FormC formC, CancellationToken cancellationToken)
    {
        if (formC.CruiseDaysDetails.Count == 0)
            return;

        var ids = formC.CruiseDaysDetails.Select(details => details.Id).Distinct().ToList();
        var deletableIds = await dbContext
            .CruiseDaysDetails.AsNoTracking()
            .Where(details =>
                ids.Contains(details.Id)
                && !details.FormsB.Any()
                && details.FormsC.Any(form => form.Id == formC.Id)
                && !details.FormsC.Any(form => form.Id != formC.Id)
            )
            .Select(details => details.Id)
            .ToHashSetAsync(cancellationToken);

        foreach (var cruiseDayDetails in formC.CruiseDaysDetails.DistinctBy(details => details.Id))
        {
            if (deletableIds.Contains(cruiseDayDetails.Id))
                dbContext.CruiseDaysDetails.Remove(cruiseDayDetails);
        }

        formC.CruiseDaysDetails.Clear();
    }

    private static void RemoveShipEquipments(FormC formC)
    {
        formC.ShipEquipments.Clear();
    }

    private void DeleteCollectedSamples(FormC formC)
    {
        dbContext.CollectedSamples.RemoveRange(formC.CollectedSamples);
        formC.CollectedSamples.Clear();
    }

    private void DeletePhotos(FormC formC)
    {
        dbContext.Photos.RemoveRange(formC.Photos);
        formC.Photos.Clear();
    }
}
