using FluentValidation;

namespace ResearchCruiseApp.Api.Applications;

public sealed class SupervisorEmailUpdateValidator : AbstractValidator<SupervisorEmailUpdateRequest>
{
    public SupervisorEmailUpdateValidator()
    {
        RuleFor(request => request.SupervisorEmail)
            .NotEmpty()
            .WithName("Adres e-mail przełożonego")
            .MaximumLength(1024)
            .EmailAddress();
    }
}
