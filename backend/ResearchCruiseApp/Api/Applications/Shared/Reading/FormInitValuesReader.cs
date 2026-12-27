using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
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
    GlobalizationService globalizationService,
    IMemoryCache memoryCache
)
{
    private const string ResearchAreasCacheKey = "catalog:research-areas";
    private const string UgUnitsCacheKey = "catalog:ug-units";
    private const string ShipEquipmentsCacheKey = "catalog:ship-equipments";
    private static readonly TimeSpan CatalogCacheDuration = TimeSpan.FromMinutes(15);

    public async Task<FormAOptions> CreateFormA(
        Guid? applicationId,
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
                (
                    user.Accepted
                    && role != null
                    && role.Name != null
                    && cruiseManagerRoleNames.Contains(role.Name)
                )
                || (assignedManagerId != null && user.Id == assignedManagerId)
                || (assignedDeputyId != null && user.Id == assignedDeputyId)
            select new
            {
                user.Id,
                user.Email,
                user.FirstName,
                user.LastName,
                user.Accepted,
                RoleName = role != null ? role.Name : null,
            }
        ).ToListAsync(cancellationToken);

        var applications = await GetApplicationsForCurrentUser(cancellationToken);

        var result = await CreatePublicFormA(cancellationToken);
        result.CruiseManagers = userRoleRows
            .Where(row =>
                (
                    row.Accepted
                    && row.RoleName is not null
                    && IdentityService.CruiseManagerRoleNames.Contains(row.RoleName)
                )
                || row.Id == assignedManagerId
            )
            .DistinctBy(row => row.Id)
            .Select(row => new UserOption
            {
                Id = Guid.Parse(row.Id),
                Email = row.Email ?? string.Empty,
                FirstName = row.FirstName,
                LastName = row.LastName,
            })
            .ToList();
        result.DeputyManagers = userRoleRows
            .Where(row =>
                (row.Accepted && row.RoleName == RoleName.CruiseManager)
                || row.Id == assignedDeputyId
            )
            .DistinctBy(row => row.Id)
            .Select(row => new UserOption
            {
                Id = Guid.Parse(row.Id),
                Email = row.Email ?? string.Empty,
                FirstName = row.FirstName,
                LastName = row.LastName,
            })
            .ToList();
        result.HistoricalResearchTasks = applications
            .SelectMany(application => application.FormA?.FormAResearchTasks ?? [])
            .Select(task => task.ResearchTask)
            .Distinct()
            .Select(ApplicationMappings.ToResearchTaskFields)
            .ToList();
        result.HistoricalContracts = await CreateHistoricalContracts(
            applications,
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
        var userIds = managerId == deputyId ? new[] { managerId } : new[] { managerId, deputyId };

        var users = await dbContext
            .Users.AsNoTracking()
            .Where(user => userIds.Contains(user.Id))
            .Select(user => new UserOption
            {
                Id = Guid.Parse(user.Id),
                Email = user.Email ?? string.Empty,
                FirstName = user.FirstName,
                LastName = user.LastName,
            })
            .ToDictionaryAsync(user => user.Id, cancellationToken);

        result.CruiseManagers = users.TryGetValue(
            application.FormA.CruiseManagerId,
            out var manager
        )
            ? [manager]
            : [];
        result.DeputyManagers = users.TryGetValue(application.FormA.DeputyManagerId, out var deputy)
            ? [deputy]
            : [];
        return result;
    }

    public async Task<FormBOptions> CreateFormB(CancellationToken cancellationToken) =>
        new() { ShipEquipments = await GetActiveShipEquipments(cancellationToken) };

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
            ResearchAreas = await GetActiveResearchAreas(cancellationToken),
            CruiseGoals = FormAValuesConstants.CruiseGoals,
            UgUnits = await GetActiveUgUnits(cancellationToken),
            HistoricalResearchTasks = [],
            HistoricalContracts = [],
            HistoricalGuestInstitutions = [],
            HistoricalSpubTasks = [],
            HistoricalPublications = [],
        };

    private async Task<List<ResearchAreaOption>> GetActiveResearchAreas(
        CancellationToken cancellationToken
    )
    {
        var cached = await memoryCache.GetOrCreateAsync(ResearchAreasCacheKey, async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = CatalogCacheDuration;
            return await dbContext
                .ResearchAreas.AsNoTracking()
                .Where(area => area.IsActive)
                .Select(area => new ResearchAreaOption(area.Id, area.Name))
                .ToListAsync(cancellationToken);
        });
        return [.. (cached ?? [])];
    }

    private async Task<List<UgUnitOption>> GetActiveUgUnits(CancellationToken cancellationToken)
    {
        var cached = await memoryCache.GetOrCreateAsync(UgUnitsCacheKey, async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = CatalogCacheDuration;
            return await dbContext
                .UgUnits.AsNoTracking()
                .Where(unit => unit.IsActive)
                .Select(unit => new UgUnitOption { Id = unit.Id, Name = unit.Name })
                .ToListAsync(cancellationToken);
        });
        return [.. (cached ?? [])];
    }

    private async Task<List<ShipEquipmentOption>> GetActiveShipEquipments(
        CancellationToken cancellationToken
    )
    {
        var cached = await memoryCache.GetOrCreateAsync(ShipEquipmentsCacheKey, async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = CatalogCacheDuration;
            return await dbContext
                .ShipEquipments.AsNoTracking()
                .Where(equipment => equipment.IsActive)
                .Select(equipment => new ShipEquipmentOption
                {
                    Id = equipment.Id,
                    Name = equipment.Name,
                })
                .ToListAsync(cancellationToken);
        });
        return [.. (cached ?? [])];
    }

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

        return used.DistinctBy(contract =>
                (
                    contract.Category,
                    contract.InstitutionName,
                    contract.InstitutionUnit,
                    contract.InstitutionLocalization,
                    contract.Description,
                    string.Join('\n', scans[contract.Id].Order())
                )
            )
            .Select(contracts.CreateWithoutScans)
            .ToList();
    }

    private async Task<List<PublicationFields>> GetHistoricalPublications(
        CancellationToken cancellationToken
    )
    {
        var userId = currentUserService.GetId();
        if (userId is null)
            return [];

        return await dbContext
            .UserPublications.AsNoTracking()
            .Where(publication => publication.UserId == userId.Value)
            .Select(publication => new PublicationFields
            {
                Id = publication.Publication.Id,
                Category = publication.Publication.Category,
                Doi = publication.Publication.Doi,
                Authors = publication.Publication.Authors,
                Title = publication.Publication.Title,
                Magazine = publication.Publication.Magazine,
                Year = publication.Publication.Year,
                MinisterialPoints = publication.Publication.MinisterialPoints,
            })
            .ToListAsync(cancellationToken);
    }
}
