using System.Globalization;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Identity;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Applications.Shared;

internal class FormInitValuesReader(
    ContractReader contracts,
    ApplicationDbContext dbContext,
    CurrentUserService currentUserService,
    UserPermissionVerifier userPermissionVerifier,
    GlobalizationService globalizationService
)
{
    public async Task<FormAOptions> CreateFormA(
        Guid? applicationId,
        bool withScans,
        CancellationToken cancellationToken
    )
    {
        var assigned = applicationId is null
            ? null
            : await dbContext
                .CruiseApplications.AsNoTracking()
                .Where(await userPermissionVerifier.GetApplicationVisibilityFilter())
                .Where(application => application.Id == applicationId && application.FormA != null)
                .Select(application => new
                {
                    application.FormA!.CruiseManagerId,
                    application.FormA.DeputyManagerId,
                })
                .SingleOrDefaultAsync(cancellationToken);

        var cruiseManagerRoleNames = IdentityService.CruiseManagerRoleNames.ToArray();
        var assignedManagerId = assigned?.CruiseManagerId.ToString();
        var assignedDeputyId = assigned?.DeputyManagerId.ToString();

        var userRoleRows = await (
            from user in dbContext.Users.AsNoTracking()
            join userRole in dbContext.UserRoles.AsNoTracking()
                on user.Id equals userRole.UserId
                into userRoles
            from userRole in userRoles.DefaultIfEmpty()
            join role in dbContext.Roles.AsNoTracking() on userRole.RoleId equals role.Id into roles
            from role in roles.DefaultIfEmpty()
            where
                (user.Accepted && cruiseManagerRoleNames.Contains(role!.Name!))
                || user.Id == assignedManagerId
                || user.Id == assignedDeputyId
            select new
            {
                Option = new UserOption
                {
                    Id = Guid.Parse(user.Id),
                    Email = user.Email ?? string.Empty,
                    FirstName = user.FirstName,
                    LastName = user.LastName,
                },
                user.Accepted,
                RoleName = role != null ? role.Name : null,
            }
        ).ToListAsync(cancellationToken);

        var applications = await GetApplicationsForCurrentUser(cancellationToken);

        var result = await CreatePublicFormA(cancellationToken);
        result.CruiseManagers = userRoleRows
            .Where(row =>
                (row.Accepted && cruiseManagerRoleNames.Contains(row.RoleName))
                || row.Option.Id == assigned?.CruiseManagerId
            )
            .Select(row => row.Option)
            .DistinctBy(option => option.Id)
            .ToList();
        result.DeputyManagers = userRoleRows
            .Where(row =>
                (row.Accepted && row.RoleName == RoleName.CruiseManager)
                || row.Option.Id == assigned?.DeputyManagerId
            )
            .Select(row => row.Option)
            .DistinctBy(option => option.Id)
            .ToList();
        result.HistoricalResearchTasks = applications
            .SelectMany(application => application.FormA?.FormAResearchTasks ?? [])
            .Select(task => task.ResearchTask)
            .Distinct()
            .Select(ApplicationMappings.ToResearchTaskFields)
            .ToList();
        result.HistoricalContracts = await CreateHistoricalContracts(
            applications,
            withScans,
            cancellationToken
        );
        result.HistoricalGuestInstitutions = applications
            .SelectMany(application => application.FormA?.FormAGuestUnits ?? [])
            .Select(unit => unit.GuestUnit.Name)
            .OfType<string>()
            .Distinct()
            .ToList();
        result.HistoricalSpubTasks = applications
            .SelectMany(application => application.FormA?.FormASpubTasks ?? [])
            .Select(task => task.SpubTask)
            .Distinct()
            .Select(ApplicationMappings.ToSpubTaskFields)
            .ToList();
        result.HistoricalPublications = await GetHistoricalPublications(cancellationToken);

        return result;
    }

    public async Task<FormAOptions> CreateFormAForSupervisor(
        CruiseApplication application,
        CancellationToken cancellationToken
    )
    {
        var result = await CreatePublicFormA(cancellationToken);
        if (application.FormA is null)
            return result;

        var managerId = application.FormA.CruiseManagerId.ToString();
        var deputyId = application.FormA.DeputyManagerId.ToString();
        var users = await dbContext
            .Users.AsNoTracking()
            .Where(user => user.Id == managerId || user.Id == deputyId)
            .Select(user => new UserOption
            {
                Id = Guid.Parse(user.Id),
                Email = user.Email ?? string.Empty,
                FirstName = user.FirstName,
                LastName = user.LastName,
            })
            .ToListAsync(cancellationToken);

        result.CruiseManagers = users.FindAll(user => user.Id == application.FormA.CruiseManagerId);
        result.DeputyManagers = users.FindAll(user => user.Id == application.FormA.DeputyManagerId);
        return result;
    }

    public async Task<FormBOptions> CreateFormB(CancellationToken cancellationToken) =>
        new()
        {
            ShipEquipments = await dbContext
                .ShipEquipments.Where(equipment => equipment.IsActive)
                .Select(equipment => new ShipEquipmentOption
                {
                    Id = equipment.Id,
                    Name = equipment.Name,
                })
                .ToListAsync(cancellationToken),
        };

    private async Task<FormAOptions> CreatePublicFormA(CancellationToken cancellationToken) =>
        new()
        {
            CruiseManagers = [],
            DeputyManagers = [],
            Years =
            [
                globalizationService.GetCurrentDate().Year.ToString(CultureInfo.InvariantCulture),
                (globalizationService.GetCurrentDate().Year + 1).ToString(
                    CultureInfo.InvariantCulture
                ),
            ],
            ShipUsages = FormAValuesConstants.ShipUsages,
            StandardSpubTasks = FormAValuesConstants.StandardSpubTasks,
            ResearchAreas = await dbContext
                .ResearchAreas.Where(area => area.IsActive)
                .Select(area => new ResearchAreaOption(area.Id, area.Name))
                .ToListAsync(cancellationToken),
            CruiseGoals = FormAValuesConstants.CruiseGoals,
            UgUnits = await dbContext
                .UgUnits.Where(unit => unit.IsActive)
                .Select(unit => new UgUnitOption { Id = unit.Id, Name = unit.Name })
                .ToListAsync(cancellationToken),
            HistoricalResearchTasks = [],
            HistoricalContracts = [],
            HistoricalGuestInstitutions = [],
            HistoricalSpubTasks = [],
            HistoricalPublications = [],
        };

    private async Task<List<CruiseApplication>> GetApplicationsForCurrentUser(
        CancellationToken cancellationToken
    )
    {
        var userId = currentUserService.GetId();
        return userId is null
            ? []
            : await dbContext
                .CruiseApplications.AsNoTracking()
                .AsSplitQuery()
                .IncludeFormA()
                .Include(application => application.FormA!.FormAResearchTasks)
                    .ThenInclude(task => task.ResearchTask)
                .Include(application => application.FormA!.FormAContracts)
                    .ThenInclude(contract => contract.Contract)
                .Include(application => application.FormA!.FormAGuestUnits)
                    .ThenInclude(unit => unit.GuestUnit)
                .Include(application => application.FormA!.FormASpubTasks)
                    .ThenInclude(task => task.SpubTask)
                .Where(application =>
                    application.FormA != null
                    && (
                        application.FormA.CruiseManagerId == userId.Value
                        || application.FormA.DeputyManagerId == userId.Value
                    )
                )
                .ToListAsync(cancellationToken);
    }

    private async Task<List<ContractFields>> CreateHistoricalContracts(
        IEnumerable<CruiseApplication> applications,
        bool withScans,
        CancellationToken cancellationToken
    )
    {
        var used = applications
            .SelectMany(application => application.FormA?.FormAContracts ?? [])
            .Select(contract => contract.Contract)
            .DistinctBy(contract => contract.Id)
            .ToList();
        var usedIds = used.Select(contract => contract.Id).ToList();
        var usedFiles = dbContext.ContractFiles.Where(file => usedIds.Contains(file.ContractId));
        // SQL Server ignores trailing zero bytes when it compares binary data, so compare the length too.
        var files = await usedFiles
            .Select(file => new
            {
                file.ContractId,
                file.FileName,
                SameContentAs = usedFiles
                    .Where(other =>
                        other.FileContent!.Length == file.FileContent!.Length
                        && other.FileContent == file.FileContent
                    )
                    .Min(other => other.Id),
            })
            .ToListAsync(cancellationToken);
        var scans = files.ToLookup(
            file => file.ContractId,
            file => $"{file.SameContentAs}:{file.FileName}"
        );

        var distinct = used.DistinctBy(contract =>
                (
                    contract.Category,
                    contract.InstitutionName,
                    contract.InstitutionUnit,
                    contract.InstitutionLocalization,
                    contract.Description,
                    string.Join('\n', scans[contract.Id].Order())
                )
            )
            .ToList();
        if (!withScans)
            return distinct.ConvertAll(contracts.CreateWithoutScans);

        var distinctIds = distinct.ConvertAll(contract => contract.Id);
        var stored = await dbContext
            .Contracts.AsNoTracking()
            .Include(contract => contract.Files)
            .Where(contract => distinctIds.Contains(contract.Id))
            .ToListAsync(cancellationToken);
        var result = new List<ContractFields>(stored.Count);
        foreach (var contract in stored)
            result.Add(await contracts.Create(contract));
        return result;
    }

    private async Task<List<PublicationFields>> GetHistoricalPublications(
        CancellationToken cancellationToken
    )
    {
        var userId = currentUserService.GetId();
        if (userId is null)
            return [];

        var publications = await dbContext
            .UserPublications.AsNoTracking()
            .Where(publication => publication.UserId == userId.Value)
            .Select(publication => publication.Publication)
            .ToListAsync(cancellationToken);
        return publications.ConvertAll(ApplicationMappings.ToPublicationFields);
    }
}
