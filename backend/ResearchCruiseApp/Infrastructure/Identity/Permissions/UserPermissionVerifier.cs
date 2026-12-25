using System.Linq.Expressions;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Identity.Contracts;

namespace ResearchCruiseApp.Infrastructure.Identity.Permissions;

internal readonly record struct ApplicationVisibilityScope(
    Guid? CurrentUserId,
    bool CanViewAny,
    bool CanViewOthers
);

internal class UserPermissionVerifier(
    IdentityService identityService,
    CurrentUserService currentUserService
)
{
    private Expression<Func<CruiseApplication, bool>>? _applicationVisibility;
    private Func<CruiseApplication, bool>? _canViewApplication;
    private Expression<Func<Cruise, bool>>? _cruiseVisibility;
    private Func<Cruise, bool>? _canViewCruise;
    private IList<string>? _currentUserRoles;

    private async Task<IList<string>> GetCurrentUserRoles() =>
        _currentUserRoles ??= await identityService.GetCurrentUserRoleNames();

    public async Task<bool> CanCurrentUserAssignRole(string roleName)
    {
        var currentUserRoles = await GetCurrentUserRoles();
        return RolePermissionPolicy.CanAssignRole(currentUserRoles, roleName);
    }

    public async Task<bool> CanCurrentUserAccess(Guid otherUserId)
    {
        var currentUserRoles = await GetCurrentUserRoles();

        var otherUserRoles = await identityService.GetUserRolesNames(otherUserId);
        return RolePermissionPolicy.CanAccessUser(currentUserRoles, otherUserRoles);
    }

    public async Task<List<UserDto>> FilterAccessibleUsers(IEnumerable<UserDto> users)
    {
        var currentUserRoles = await GetCurrentUserRoles();
        return users
            .Where(user => RolePermissionPolicy.CanAccessUser(currentUserRoles, user.Roles))
            .ToList();
    }

    public async Task<bool> CanCurrentUserViewCruiseApplication(CruiseApplication cruiseApplication)
    {
        _canViewApplication ??= (await GetApplicationVisibilityFilter()).Compile();
        return _canViewApplication(cruiseApplication);
    }

    internal async Task<ApplicationVisibilityScope> GetApplicationVisibilityScope()
    {
        var currentUserRoles = await GetCurrentUserRoles();
        var currentUserId = currentUserService.GetId();

        if (currentUserId is null || currentUserRoles.All(role => role == RoleName.Guest))
            return new ApplicationVisibilityScope(null, false, false);

        var canViewOthers =
            currentUserRoles.Contains(RoleName.Administrator)
            || currentUserRoles.Contains(RoleName.Shipowner)
            || currentUserRoles.Contains(RoleName.ShipCrew);

        return new ApplicationVisibilityScope(currentUserId, true, canViewOthers);
    }

    public async Task<Expression<Func<CruiseApplication, bool>>> GetApplicationVisibilityFilter()
    {
        if (_applicationVisibility is not null)
            return _applicationVisibility;

        var scope = await GetApplicationVisibilityScope();
        if (!scope.CanViewAny)
            return _applicationVisibility = application => false;

        var currentUserId = scope.CurrentUserId;
        var canViewOthers = scope.CanViewOthers;

        return _applicationVisibility = application =>
            (canViewOthers && application.Status != CruiseApplicationStatus.Draft)
            || (
                application.FormA != null
                && (
                    application.FormA.CruiseManagerId == currentUserId
                    || application.FormA.DeputyManagerId == currentUserId
                )
            );
    }

    public async Task<bool> CanCurrentUserViewCruise(Cruise cruise)
    {
        _canViewCruise ??= (await GetCruiseVisibilityFilter()).Compile();
        return _canViewCruise(cruise);
    }

    public async Task<Expression<Func<Cruise, bool>>> GetCruiseVisibilityFilter()
    {
        if (_cruiseVisibility is not null)
            return _cruiseVisibility;

        var currentUserRoles = await GetCurrentUserRoles();
        var currentUserId = currentUserService.GetId();

        if (currentUserId is null)
            return _cruiseVisibility = cruise => false;

        if (
            currentUserRoles.Contains(RoleName.Administrator)
            || currentUserRoles.Contains(RoleName.Shipowner)
            || currentUserRoles.Contains(RoleName.Guest)
            || currentUserRoles.Contains(RoleName.ShipCrew)
        )
        {
            return _cruiseVisibility = cruise => true;
        }

        return _cruiseVisibility = cruise =>
            cruise.CruiseApplications.Any(cruiseApplication =>
                cruiseApplication.FormA != null
                && (
                    cruiseApplication.FormA.DeputyManagerId == currentUserId
                    || cruiseApplication.FormA.CruiseManagerId == currentUserId
                )
            );
    }

    public async Task<bool> CanCurrentUserAddForm(CruiseApplication cruiseApplication)
    {
        var currentUserRoles = await GetCurrentUserRoles();

        if (cruiseApplication.FormA is null)
            return false;

        var currentUserId = currentUserService.GetId();
        if (
            currentUserId is null
            || !await identityService.IsActiveWithAnyRole(
                currentUserId.Value,
                IdentityService.CruiseManagerRoleNames
            )
        )
            return false;

        if (cruiseApplication.Status == CruiseApplicationStatus.Draft)
            return currentUserId == cruiseApplication.FormA.CruiseManagerId
                || currentUserId == cruiseApplication.FormA.DeputyManagerId;

        return RolePermissionPolicy.CanAddApplicationForm(
            currentUserRoles,
            currentUserId.Value,
            cruiseApplication.FormA.CruiseManagerId,
            cruiseApplication.FormA.DeputyManagerId
        );
    }

    public async Task<bool> CanCurrentUserViewForm(CruiseApplication cruiseApplication)
    {
        var currentUserId = currentUserService.GetId();
        var currentUserRoles = await GetCurrentUserRoles();
        var cruiseManagerId = cruiseApplication.FormA?.CruiseManagerId;
        var deputyManagerId = cruiseApplication.FormA?.DeputyManagerId;

        if (currentUserId is null || currentUserRoles.All(role => role == RoleName.Guest))
            return false;

        if (
            currentUserRoles.Contains(RoleName.Administrator)
            || currentUserRoles.Contains(RoleName.Shipowner)
            || currentUserRoles.Contains(RoleName.ShipCrew)
        )
        {
            if (cruiseApplication.Status == CruiseApplicationStatus.Draft)
            {
                return currentUserId == cruiseManagerId || currentUserId == deputyManagerId;
            }

            return true;
        }

        return cruiseApplication.FormA?.CruiseManagerId == currentUserId
            || cruiseApplication.FormA?.DeputyManagerId == currentUserId;
    }

    public async Task<bool> CanUserDeactivate(Guid otherUserId)
    {
        var currentUserRoles = await GetCurrentUserRoles();
        var currentUserId = currentUserService.GetId();

        if (currentUserRoles.Contains(RoleName.Administrator))
            return currentUserId != otherUserId;

        if (currentUserRoles.Contains(RoleName.Shipowner))
        {
            var otherUserRoles = await identityService.GetUserRolesNames(otherUserId);

            return !otherUserRoles.Contains(RoleName.Administrator)
                && !otherUserRoles.Contains(RoleName.Shipowner);
        }

        return false;
    }

    public async Task<bool> CanUserDeleteOtherUsers(Guid otherUserId)
    {
        var currentUserRoles = await GetCurrentUserRoles();

        var otherUserRoles = await identityService.GetUserRolesNames(otherUserId);
        return RolePermissionPolicy.CanDeleteUser(currentUserRoles, otherUserRoles);
    }
}
