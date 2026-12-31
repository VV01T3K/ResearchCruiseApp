using System.Linq.Expressions;
using ResearchCruiseApp.Infrastructure.Identity.Contracts;

namespace ResearchCruiseApp.Infrastructure.Identity;

internal static class UserMappings
{
    public static UserDto ToUserDto(User user) =>
        new()
        {
            Id = Guid.Parse(user.Id),
            UserName = user.UserName ?? string.Empty,
            Email = user.Email ?? string.Empty,
            FirstName = user.FirstName,
            LastName = user.LastName,
            EmailConfirmed = user.EmailConfirmed,
            Accepted = user.Accepted,
        };

    public static readonly Expression<Func<User, CruiseManagerOptionDto>> ToCruiseManagerOptionDto =
        user => new CruiseManagerOptionDto
        {
            Id = Guid.Parse(user.Id),
            Email = user.Email ?? string.Empty,
            FirstName = user.FirstName,
            LastName = user.LastName,
        };
}
