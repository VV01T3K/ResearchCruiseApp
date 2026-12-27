using System.Collections.Immutable;
using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using System.Linq.Expressions;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using NeoSmart.Utils;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Infrastructure.Identity.Contracts;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Infrastructure.Identity;

internal enum SeedUserStatus
{
    AlreadyComplete,
    Created,
}

internal class IdentityService(
    UserManager<User> userManager,
    RoleManager<IdentityRole> roleManager,
    EmailSender emailSender,
    RandomGenerator randomGenerator,
    CurrentUserService currentUserService,
    IOptions<JwtSettings> jwtSettings,
    ApplicationDbContext dbContext,
    TimeProvider clock,
    ILogger<IdentityService> logger
)
{
    internal static readonly ImmutableArray<string> CruiseManagerRoleNames =
    [
        RoleName.Administrator,
        RoleName.Shipowner,
        RoleName.CruiseManager,
    ];
    private static readonly string[] CruiseManagerRoleNamesArray = [.. CruiseManagerRoleNames];

    private sealed record UserAccessState(bool Accepted, List<string> Roles);

    private readonly Dictionary<Guid, UserAccessState?> _accessCache = [];

    public void ForgetAccessStates() => _accessCache.Clear();

    private async Task<UserAccessState?> GetUserAccessState(
        Guid userId,
        CancellationToken cancellationToken = default
    )
    {
        if (_accessCache.TryGetValue(userId, out var cached))
            return cached;

        var userIdString = userId.ToString();
        var state = await dbContext
            .Users.AsNoTracking()
            .Where(user => user.Id == userIdString)
            .Select(user => new UserAccessState(
                user.Accepted,
                (
                    from userRole in dbContext.UserRoles
                    join role in dbContext.Roles on userRole.RoleId equals role.Id
                    where userRole.UserId == user.Id && role.Name != null
                    select role.Name
                ).ToList()
            ))
            .SingleOrDefaultAsync(cancellationToken);

        _accessCache[userId] = state;
        return state;
    }

    public async Task<UserDto?> GetUserDtoById(Guid id)
    {
        var user = await userManager.FindByIdAsync(id.ToString());
        return user is null ? null : await CreateUserDto(user);
    }

    public async Task<List<UserDto>> GetAllUsersDtos(CancellationToken cancellationToken)
    {
        var users = await userManager
            .Users.AsNoTracking()
            .Select(user => new
            {
                user.Id,
                user.UserName,
                user.Email,
                user.FirstName,
                user.LastName,
                user.EmailConfirmed,
                user.Accepted,
            })
            .ToListAsync(cancellationToken);
        var userRoles = await (
            from userRole in dbContext.UserRoles.AsNoTracking()
            join role in dbContext.Roles.AsNoTracking() on userRole.RoleId equals role.Id
            select new { userRole.UserId, role.Name }
        ).ToListAsync(cancellationToken);
        var rolesByUserId = userRoles.ToLookup(
            userRole => userRole.UserId,
            userRole => userRole.Name!
        );

        return users
            .Select(user => new UserDto
            {
                Id = Guid.Parse(user.Id),
                UserName = user.UserName ?? string.Empty,
                Email = user.Email ?? string.Empty,
                FirstName = user.FirstName,
                LastName = user.LastName,
                EmailConfirmed = user.EmailConfirmed,
                Accepted = user.Accepted,
                Roles = rolesByUserId[user.Id].ToList(),
            })
            .ToList();
    }

    public async Task<Dictionary<Guid, CruiseManagerOptionDto>> GetCruiseManagerOptionsByIds(
        IEnumerable<Guid> ids,
        CancellationToken cancellationToken
    )
    {
        var userIds = ids.Where(id => id != Guid.Empty)
            .Select(id => id.ToString())
            .Distinct()
            .ToList();
        if (userIds.Count == 0)
            return [];

        var users = await userManager
            .Users.AsNoTracking()
            .Where(user => userIds.Contains(user.Id))
            .Select(user => new
            {
                user.Id,
                user.Email,
                user.FirstName,
                user.LastName,
            })
            .ToListAsync(cancellationToken);

        return users.ToDictionary(
            user => Guid.Parse(user.Id),
            user => new CruiseManagerOptionDto
            {
                Id = Guid.Parse(user.Id),
                Email = user.Email ?? string.Empty,
                FirstName = user.FirstName,
                LastName = user.LastName,
            }
        );
    }

    public async Task<List<CruiseManagerOptionDto>> GetAllCruiseManagersDtos(
        CancellationToken cancellationToken
    )
    {
        var users = await dbContext
            .Users.AsNoTracking()
            .Where(user =>
                user.Accepted
                && (
                    from userRole in dbContext.UserRoles
                    join role in dbContext.Roles on userRole.RoleId equals role.Id
                    where
                        userRole.UserId == user.Id
                        && CruiseManagerRoleNamesArray.Contains(role.Name!)
                    select userRole
                ).Any()
            )
            .Select(user => new
            {
                user.Id,
                user.Email,
                user.FirstName,
                user.LastName,
            })
            .ToListAsync(cancellationToken);

        return users
            .Select(user => new CruiseManagerOptionDto
            {
                Id = Guid.Parse(user.Id),
                Email = user.Email ?? string.Empty,
                FirstName = user.FirstName,
                LastName = user.LastName,
            })
            .ToList();
    }

    public async Task<bool> IsActiveWithAnyRole(
        Guid id,
        IEnumerable<string> roleNames,
        CancellationToken cancellationToken = default
    )
    {
        var state = await GetUserAccessState(id, cancellationToken);
        return state is { Accepted: true } && roleNames.Any(state.Roles.Contains);
    }

    public async Task<bool> UserWithEmailExists(string email)
    {
        return await userManager.FindByEmailAsync(email) is not null;
    }

    public async Task<Result> AcceptUser(Guid id)
    {
        var user = await userManager.FindByIdAsync(id.ToString());
        if (user is null)
            return Error.ResourceNotFound();

        user.Accepted = true;

        var identityResult = await userManager.UpdateAsync(user);
        if (!identityResult.Succeeded)
            return identityResult.ToApplicationResult();

        _accessCache.Remove(id);
        await emailSender.SendAccountAcceptedMessage(await CreateUserDto(user));

        return Result.Empty;
    }

    public async Task<Result> DeactivateUser(Guid id)
    {
        var user = await userManager.FindByIdAsync(id.ToString());
        if (user is null)
            return Error.ForbiddenOperation();

        user.Accepted = false;
        user.RefreshToken = null;
        user.RefreshTokenExpiry = null;

        var identityResult = await userManager.UpdateAsync(user);
        if (identityResult.Succeeded)
            _accessCache.Remove(id);

        return identityResult.Succeeded ? Result.Empty : identityResult.ToApplicationResult();
    }

    public async Task<Result> ConfirmEmail(Guid userId, string code)
    {
        var invalidLink = Error.InvalidArgument(
            "Link potwierdzający jest nieprawidłowy lub wygasł."
        );

        if (await userManager.FindByIdAsync(userId.ToString()) is not { } user)
            return invalidLink;

        try
        {
            code = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(code));
        }
        catch (FormatException)
        {
            return invalidLink;
        }

        var result = await userManager.ConfirmEmailAsync(user, code);

        return result.Succeeded ? Result.Empty : invalidLink;
    }

    public async Task<Result> RegisterUser(RegisterFormDto registerForm, string roleName)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync();

        if (!userManager.SupportsUserEmail)
            return Error.ServiceUnavailable();

        var user = CreateUser(registerForm);
        var identityResult = await userManager.CreateAsync(user, registerForm.Password);
        if (!identityResult.Succeeded)
            return identityResult.ToApplicationResult();

        identityResult = await userManager.AddToRoleAsync(user, roleName);
        if (!identityResult.Succeeded)
            return identityResult.ToApplicationResult();

        if (Guid.TryParse(user.Id, out var createdUserId))
            _accessCache.Remove(createdUserId);

        var emailConfirmationCode = await CreateEmailConfirmationCode(user);
        await emailSender.SendEmailConfirmationEmail(
            await CreateUserDto(user),
            roleName,
            emailConfirmationCode
        );

        await transaction.CommitAsync();
        return identityResult.ToApplicationResult();
    }

    public async Task<Result<LoginResponseDto>> LoginUser(string email, string password)
    {
        var user = await userManager.FindByEmailAsync(email);
        if (
            user is not { Accepted: true, EmailConfirmed: true }
            || !await userManager.CheckPasswordAsync(user, password)
        )
        {
            return Error.UnknownIdentity("Podano błędne hasło lub użytkownik nie istnieje.");
        }

        return await CreateLoginResponseDto(user);
    }

    public async Task ResendEmailConfirmationEmail(string email, string roleName)
    {
        var user = await userManager.FindByEmailAsync(email);
        if (user is null)
            return; // According to Microsoft, responding with an error would give too much information

        var emailConfirmationCode = await CreateEmailConfirmationCode(user);
        var userDto = await CreateUserDto(user);

        await emailSender.SendEmailConfirmationEmail(userDto, roleName, emailConfirmationCode);
    }

    public async Task<Result<LoginResponseDto>> RefreshUserTokens(string refreshToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
            return Error.UnknownIdentity();

        var refreshTokenHash = HashRefreshToken(refreshToken);
        var user = await userManager.Users.SingleOrDefaultAsync(candidate =>
            candidate.RefreshToken == refreshTokenHash
        );
        if (
            user is null
            || !user.Accepted
            || !user.EmailConfirmed
            || user.RefreshTokenExpiry is null
            || user.RefreshTokenExpiry < clock.GetUtcNow().UtcDateTime
        )
            return Error.UnknownIdentity();

        return await CreateLoginResponseDto(user);
    }

    public async Task RevokeRefreshToken(string refreshToken)
    {
        var refreshTokenHash = HashRefreshToken(refreshToken);
        await RevokeRefreshToken(user => user.RefreshToken == refreshTokenHash);
    }

    public async Task RevokeRefreshToken(Guid userId)
    {
        await RevokeRefreshToken(user => user.Id == userId.ToString());
    }

    private async Task RevokeRefreshToken(Expression<Func<User, bool>> userPredicate)
    {
        await userManager
            .Users.Where(userPredicate)
            .ExecuteUpdateAsync(properties =>
                properties
                    .SetProperty(user => user.RefreshToken, (string?)null)
                    .SetProperty(user => user.RefreshTokenExpiry, (DateTime?)null)
                    .SetProperty(user => user.ConcurrencyStamp, Guid.NewGuid().ToString())
            );
    }

    public async Task<Result> ChangePassword(ChangePasswordFormDto changePasswordFormDto)
    {
        var userId = currentUserService.GetId();
        if (userId is null)
            return Error.ResourceNotFound();

        var user = await userManager.FindByIdAsync(userId.ToString()!);
        if (user is null)
            return Error.ResourceNotFound();

        var identityResult = await userManager.ChangePasswordAsync(
            user,
            changePasswordFormDto.Password,
            changePasswordFormDto.NewPassword
        );

        if (!identityResult.Succeeded)
            return Error.InvalidArgument();

        user.RefreshToken = null;
        user.RefreshTokenExpiry = null;
        await userManager.UpdateAsync(user);
        return Result.Empty;
    }

    public async Task<Result> EnablePasswordReset(ForgotPasswordFormDto forgotPasswordFormDto)
    {
        var user = await userManager.FindByEmailAsync(forgotPasswordFormDto.Email);
        if (user is null)
            return Error.ResourceNotFound();

        var code = await userManager.GeneratePasswordResetTokenAsync(user);
        code = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(code));

        var userDto = await GetUserDtoById(Guid.Parse(user.Id));
        if (userDto is null)
            return Error.ResourceNotFound();

        await emailSender.SendPasswordResetMessage(userDto, code);

        return Result.Empty;
    }

    public async Task<Result> ResetPassword(ResetPasswordFormDto resetPasswordFormDto)
    {
        var invalidLink = Error.InvalidArgument(
            "Link do resetowania hasła jest nieprawidłowy lub wygasł."
        );

        string email;
        string resetCode;
        try
        {
            email = Encoding.UTF8.GetString(UrlBase64.Decode(resetPasswordFormDto.EmailBase64));
            resetCode = Encoding.UTF8.GetString(UrlBase64.Decode(resetPasswordFormDto.ResetCode));
        }
        catch (FormatException)
        {
            return invalidLink;
        }

        var user = await userManager.FindByEmailAsync(email);
        if (user is null)
            return invalidLink;

        var refreshToken = user.RefreshToken;
        var refreshTokenExpiry = user.RefreshTokenExpiry;
        user.RefreshToken = null;
        user.RefreshTokenExpiry = null;
        var result = await userManager.ResetPasswordAsync(
            user,
            resetCode,
            resetPasswordFormDto.Password
        );

        if (result.Succeeded)
            return Result.Empty;

        user.RefreshToken = refreshToken;
        user.RefreshTokenExpiry = refreshTokenExpiry;
        return invalidLink;
    }

    public async Task<Result<SeedUserStatus>> EnsureSeedUserWithRole(
        string email,
        string firstName,
        string lastName,
        string password,
        string roleName
    )
    {
        var existingTransaction = dbContext.Database.CurrentTransaction;
        await using var transaction = existingTransaction is null
            ? await dbContext.Database.BeginTransactionAsync()
            : null;
        var savepoint = Guid.NewGuid().ToString("N");
        if (existingTransaction is not null)
            await existingTransaction.CreateSavepointAsync(savepoint);

        try
        {
            var result = await EnsureSeedUserCore(email, firstName, lastName, password, roleName);
            if (!result.IsSuccess)
            {
                if (existingTransaction is not null)
                    await existingTransaction.RollbackToSavepointAsync(savepoint);
                return result;
            }

            if (transaction is not null)
                await transaction.CommitAsync();
            else
                await existingTransaction!.ReleaseSavepointAsync(savepoint);
            return result;
        }
        catch
        {
            if (existingTransaction is not null)
                await existingTransaction.RollbackToSavepointAsync(savepoint);
            throw;
        }
    }

    private async Task<Result<SeedUserStatus>> EnsureSeedUserCore(
        string email,
        string firstName,
        string lastName,
        string password,
        string roleName
    )
    {
        var existingUser = await userManager.FindByEmailAsync(email);
        if (existingUser is not null)
        {
            if (await userManager.IsInRoleAsync(existingUser, roleName))
                return SeedUserStatus.AlreadyComplete;

            var deleteResult = await userManager.DeleteAsync(existingUser);
            if (!deleteResult.Succeeded)
                return deleteResult.ToApplicationResult().Error!;

            if (Guid.TryParse(existingUser.Id, out var deletedUserId))
                _accessCache.Remove(deletedUserId);
        }

        var result = await CreateUserWithRoles(email, firstName, lastName, password, [roleName]);
        if (!result.IsSuccess)
            return result.Error!;

        try
        {
            await emailSender.SendAccountCreatedMessage(
                await CreateUserDto(result.Data!),
                roleName,
                password
            );
        }
        catch (Exception exception)
        {
            logger.LogWarning(exception, "Seed user notification could not be queued");
            throw;
        }

        return SeedUserStatus.Created;
    }

    public async Task<Result> AddUserWithRoles(
        string email,
        string firstName,
        string lastName,
        string password,
        IReadOnlyCollection<string> roleNames
    )
    {
        var result = await CreateUserWithRoles(email, firstName, lastName, password, roleNames);
        if (!result.IsSuccess)
            return result.Error!;

        await emailSender.SendAccountCreatedMessage(
            await CreateUserDto(result.Data!),
            roleNames.First(),
            password
        );

        return Result.Empty;
    }

    private async Task<Result<User>> CreateUserWithRoles(
        string email,
        string firstName,
        string lastName,
        string password,
        IReadOnlyCollection<string> roleNames
    )
    {
        var user = CreateUser(email, firstName, lastName, true, true);
        var identityResult = await userManager.CreateAsync(user, password);
        if (!identityResult.Succeeded)
            return identityResult.ToApplicationResult().Error!;

        identityResult = await userManager.AddToRolesAsync(user, roleNames);
        if (identityResult.Succeeded)
            return user;

        var deleteResult = await userManager.DeleteAsync(user);
        return (deleteResult.Succeeded ? identityResult : deleteResult)
            .ToApplicationResult()
            .Error!;
    }

    public async Task<IList<string>> GetUserRolesNames(Guid userId)
    {
        var state = await GetUserAccessState(userId);
        return state is null ? [] : [.. state.Roles];
    }

    public async Task<IList<string>> GetCurrentUserRoleNames()
    {
        var currentUserId = currentUserService.GetId();
        if (currentUserId is null)
            return [];

        return await GetUserRolesNames(currentUserId.Value);
    }

    public Task<List<string?>> GetAllRoleNames(CancellationToken cancellationToken)
    {
        return roleManager
            .Roles.AsNoTracking()
            .Select(role => role.Name)
            .ToListAsync(cancellationToken);
    }

    public async Task<Result> DeleteUser(Guid userId, CancellationToken cancellationToken = default)
    {
        var userRoles = await GetUserRolesNames(userId);
        if (!userRoles.Contains(RoleName.Administrator))
            return await DeleteUserCore(userId);

        return await ExecuteAdminInvariantGuarded(
            userId,
            "Nie można usunąć ostatniego administratora",
            () => DeleteUserCore(userId)
        );
    }

    public async Task<Result> UpdateUser(
        Guid userId,
        string? email,
        string? firstName,
        string? lastName,
        CancellationToken cancellationToken = default
    )
    {
        return await UpdateUserCore(userId, email, firstName, lastName);
    }

    public async Task<Result> AddUserRole(
        Guid userId,
        string roleName,
        CancellationToken cancellationToken = default
    )
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
            return Error.ResourceNotFound();

        var identityResult = await userManager.AddToRoleAsync(user, roleName);
        if (identityResult.Succeeded)
            _accessCache.Remove(userId);
        return identityResult.Succeeded ? Result.Empty : identityResult.ToApplicationResult();
    }

    public async Task<Result> RemoveUserRole(
        Guid userId,
        string roleName,
        CancellationToken cancellationToken = default
    )
    {
        if (roleName != RoleName.Administrator)
            return await RemoveUserRoleCore(userId, roleName);

        return await ExecuteAdminInvariantGuarded(
            userId,
            "Nie można odebrać roli ostatniemu administratorowi",
            () => RemoveUserRoleCore(userId, roleName)
        );
    }

    public async Task<Result> ReplaceUserRoles(Guid userId, string roleName)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
            return Error.ResourceNotFound();

        var currentRoles = await userManager.GetRolesAsync(user);
        if (
            roleName != RoleName.Administrator
            && currentRoles.Contains(RoleName.Administrator)
            && await GetUsersCountInRole(RoleName.Administrator) <= 1
        )
        {
            return Error.Conflict("Nie można odebrać roli ostatniemu administratorowi");
        }

        var identityResult = await userManager.RemoveFromRolesAsync(
            user,
            currentRoles.Where(currentRole => currentRole != roleName)
        );
        if (identityResult.Succeeded && !currentRoles.Contains(roleName))
            identityResult = await userManager.AddToRoleAsync(user, roleName);

        _accessCache.Remove(userId);
        return identityResult.ToApplicationResult();
    }

    private async Task<Result> DeleteUserCore(Guid userId)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
            return Error.ResourceNotFound();

        var identityResult = await userManager.DeleteAsync(user);
        if (identityResult.Succeeded)
            _accessCache.Remove(userId);

        return identityResult.Succeeded ? Result.Empty : identityResult.ToApplicationResult();
    }

    private Task<int> GetUsersCountInRole(string roleName)
    {
        return (
            from userRole in dbContext.UserRoles
            join role in dbContext.Roles on userRole.RoleId equals role.Id
            where role.Name == roleName
            select userRole
        ).CountAsync();
    }

    private async Task<Result> ExecuteAdminInvariantGuarded(
        Guid userId,
        string conflictMessage,
        Func<Task<Result>> mutation
    )
    {
        var userRoles = await GetUserRolesNames(userId);
        if (userRoles.Contains(RoleName.Administrator))
        {
            var adminCount = await GetUsersCountInRole(RoleName.Administrator);
            if (adminCount <= 1)
                return Error.Conflict(conflictMessage);
        }

        return await mutation();
    }

    private async Task<Result> UpdateUserCore(
        Guid userId,
        string? email,
        string? firstName,
        string? lastName
    )
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
            return Error.ResourceNotFound();

        if (email is not null && email != user.Email && await UserWithEmailExists(email))
            return Error.Conflict("Użytkownik o tym adresie e-mail już istnieje");

        user.EmailConfirmed = (email == user.Email || email is null) && user.EmailConfirmed;
        user.Email = email ?? user.Email;
        user.FirstName = firstName ?? user.FirstName;
        user.LastName = lastName ?? user.LastName;

        var identityResult = await userManager.UpdateAsync(user);
        if (!identityResult.Succeeded)
            return identityResult.ToApplicationResult();

        var userRoles = await userManager.GetRolesAsync(user);

        if (user is { EmailConfirmed: false, Email: not null })
        {
            await ResendEmailConfirmationEmail(user.Email, userRoles.First());
        }

        return Result.Empty;
    }

    private async Task<Result> RemoveUserRoleCore(Guid userId, string roleName)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
            return Error.ResourceNotFound();

        var identityResult = await userManager.RemoveFromRoleAsync(user, roleName);
        if (identityResult.Succeeded)
            _accessCache.Remove(userId);
        return identityResult.Succeeded ? Result.Empty : identityResult.ToApplicationResult();
    }

    private static User CreateUser(RegisterFormDto registerFormDto) =>
        CreateUser(
            registerFormDto.Email,
            registerFormDto.FirstName,
            registerFormDto.LastName,
            false
        );

    private static User CreateUser(
        string email,
        string firstName,
        string lastName,
        bool accepted,
        bool emailConfirmed = false
    )
    {
        return new User
        {
            UserName = email,
            Email = email,
            FirstName = firstName,
            LastName = lastName,
            Accepted = accepted,
            EmailConfirmed = emailConfirmed,
        };
    }

    private async Task<UserDto> CreateUserDto(User user)
    {
        var userDto = UserMappings.ToUserDto(user);
        userDto.Roles = await GetUserRolesNames(userDto.Id);

        return userDto;
    }

    private async Task<Result<LoginResponseDto>> CreateLoginResponseDto(User user)
    {
        var roles = await userManager.GetRolesAsync(user);
        var accessToken = CreateAccessToken(user, roles);

        var (refreshToken, refreshTokenExpiry) = CreateRefreshToken();

        user.RefreshToken = HashRefreshToken(refreshToken);
        user.RefreshTokenExpiry = refreshTokenExpiry;

        var identityResult = await userManager.UpdateAsync(user);
        var concurrencyError = identityResult.Errors.FirstOrDefault(error =>
            error.Code == nameof(IdentityErrorDescriber.ConcurrencyFailure)
        );

        if (concurrencyError is not null)
            return Error.Conflict("Wykonano wiele żądań w zbyt krótkim odstępie czasowym.");
        if (!identityResult.Succeeded)
            return Error.ServerError();

        var userDto = UserMappings.ToUserDto(user);
        userDto.Roles = roles;

        var loginResponseDto = new LoginResponseDto
        {
            AccessToken = new JwtSecurityTokenHandler().WriteToken(accessToken),
            AccessTokenExpirationDate = accessToken.ValidTo,
            RefreshToken = refreshToken,
            RefreshTokenExpirationDate = refreshTokenExpiry.ToUniversalTime(),
            User = userDto,
        };
        return loginResponseDto;
    }

    private async Task<string> CreateEmailConfirmationCode(User user)
    {
        var code = await userManager.GenerateEmailConfirmationTokenAsync(user);
        code = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(code));

        return code;
    }

    private JwtSecurityToken CreateAccessToken(User user, IList<string> roles)
    {
        var settings = jwtSettings.Value;
        var authenticationClaims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
        };

        authenticationClaims.AddRange(roles.Select(role => new Claim(ClaimTypes.Role, role)));

        var securityKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.Secret));
        return new JwtSecurityToken(
            issuer: settings.ValidIssuer,
            audience: settings.ValidAudience,
            expires: clock.GetUtcNow().UtcDateTime.AddSeconds(settings.AccessTokenLifetimeSeconds),
            claims: authenticationClaims,
            signingCredentials: new SigningCredentials(securityKey, SecurityAlgorithms.HmacSha256)
        );
    }

    private (string token, DateTime expiry) CreateRefreshToken()
    {
        var expiry = clock
            .GetUtcNow()
            .UtcDateTime.AddSeconds(jwtSettings.Value.RefreshTokenLifetimeSeconds);
        var token = Convert.ToBase64String(randomGenerator.CreateSecureCodeBytes());

        return (token, expiry);
    }

    private static string HashRefreshToken(string refreshToken)
    {
        return Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(refreshToken)));
    }
}
