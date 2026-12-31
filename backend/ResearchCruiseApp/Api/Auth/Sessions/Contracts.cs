using ResearchCruiseApp.Api.Users;
using ResearchCruiseApp.Infrastructure.Identity.Contracts;

namespace ResearchCruiseApp.Api.Auth;

public sealed record LoginRequest(string Email, string Password);

public sealed record TokenResponse(
    string AccessToken,
    DateTime AccessTokenExpirationDate,
    DateTime RefreshTokenExpirationDate,
    CurrentUserResponse? User = null
)
{
    public static TokenResponse From(LoginResponseDto response)
    {
        return new TokenResponse(
            response.AccessToken,
            response.AccessTokenExpirationDate,
            response.RefreshTokenExpirationDate,
            CurrentUserResponse.From(response.User)
        );
    }
}
