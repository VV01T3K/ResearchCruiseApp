using System.Globalization;
using System.Resources;
using System.Text;
using Microsoft.IdentityModel.Tokens;
using NeoSmart.Utils;
using ResearchCruiseApp.App_GlobalResources;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Identity.Contracts;

namespace ResearchCruiseApp.Infrastructure.Email;

internal class EmailSender(
    IConfiguration configuration,
    TemplateFileReader templateFileReader,
    GlobalizationService globalizationService,
    EmailOutbox outbox
)
{
    private static readonly CultureInfo PolishCulture = new("pl-pl");
    private static readonly ResourceManager RolesResourceManager = new(
        "ResearchCruiseApp.App_GlobalResources.Roles",
        typeof(Roles).Assembly
    );

    public async Task SendEmailConfirmationEmail(
        UserDto userDto,
        string roleName,
        string emailConfirmationCode
    )
    {
        var link =
            GetFrontEndUrl() + $"/confirm-email?userId={userDto.Id}&code={emailConfirmationCode}";

        var messageTemplate = await templateFileReader.ReadEmailConfirmationMessageTemplate();
        var emailSubject = await templateFileReader.ReadEmailConfirmationEmailSubject();

        var emailMessage = messageTemplate
            .Replace("{{firstName}}", userDto.FirstName)
            .Replace("{{lastName}}", userDto.LastName)
            .Replace("{{roleText}}", $" {RolesResourceManager.GetString(roleName, PolishCulture)} ")
            .Replace("{{link}}", link);

        await SendEmail(userDto.Email, emailSubject, emailMessage);
    }

    public async Task SendAccountCreatedMessage(UserDto userDto, string roleName, string password)
    {
        var messageTemplate = await templateFileReader.ReadAccountCreatedMessageTemplate();
        var emailSubject = await templateFileReader.ReadAccountCreatedEmailSubject();

        var emailMessage = messageTemplate
            .Replace("{{firstName}}", userDto.FirstName)
            .Replace("{{lastName}}", userDto.LastName)
            .Replace("{{roleText}}", $" {RolesResourceManager.GetString(roleName, PolishCulture)} ")
            .Replace("{{password}}", password);

        await SendEmail(userDto.Email, emailSubject, emailMessage);
    }

    public async Task SendAccountAcceptedMessage(UserDto userDto)
    {
        var messageTemplate = await templateFileReader.ReadAccountAcceptedMessageTemplate();
        var emailSubject = await templateFileReader.ReadAccountAcceptedEmailSubject();

        var emailMessage = messageTemplate
            .Replace("{{firstName}}", userDto.FirstName)
            .Replace("{{lastName}}", userDto.LastName);

        await SendEmail(userDto.Email, emailSubject, emailMessage);
    }

    public async Task SendPasswordResetMessage(UserDto userDto, string resetCode)
    {
        var messageTemplate = await templateFileReader.ReadPasswordResetMessageTemplate();
        var emailSubject = await templateFileReader.ReadPasswordResetEmailSubject();
        var emailBase64 = UrlBase64.Encode(Encoding.UTF8.GetBytes(userDto.Email));

        var link =
            GetFrontEndUrl() + $"/reset-password?emailBase64={emailBase64}&resetCode={resetCode}";

        var emailMessage = messageTemplate.Replace("{{link}}", link);

        await SendEmail(userDto.Email, emailSubject, emailMessage);
    }

    public async Task SendRequestToSupervisorMessage(
        Guid cruiseApplicationId,
        byte[] supervisorCode,
        UserDto cruiseManager,
        string supervisorEmail
    )
    {
        var supervisorCodeEncoded = Base64UrlEncoder.Encode(supervisorCode);

        var link =
            GetFrontEndUrl()
            + $"/cruise-approval?cruiseApplicationId={cruiseApplicationId}&supervisorCode={supervisorCodeEncoded}";

        var messageTemplate = await templateFileReader.ReadRequestToSupervisorMessageTemplate();
        var emailSubject = await templateFileReader.ReadRequestToSupervisorEmailSubject();

        var emailMessage = messageTemplate
            .Replace("{{cruiseManagerFirstName}}", cruiseManager.FirstName)
            .Replace("{{cruiseManagerLastName}}", cruiseManager.LastName)
            .Replace("{{cruiseManagerEmail}}", cruiseManager.Email)
            .Replace("{{link}}", link);

        await SendEmail(supervisorEmail, emailSubject, emailMessage);
    }

    public async Task StageCruiseConfirmMessage(
        Cruise cruise,
        CruiseManagerOptionDto cruiseManager,
        string email
    )
    {
        var messageTemplate = await templateFileReader.ReadCruiseConfirmedMessageTemplate();
        var emailSubject = await templateFileReader.ReadCruiseConfirmedSubject();

        var emailMessage = messageTemplate
            .Replace("{{startDate}}", globalizationService.GetLocalString(cruise.StartDate))
            .Replace("{{endDate}}", globalizationService.GetLocalString(cruise.EndDate))
            .Replace("{{firstName}}", cruiseManager.FirstName)
            .Replace("{{lastName}}", cruiseManager.LastName);

        outbox.Stage(email, emailSubject, emailMessage);
    }

    private Task SendEmail(string email, string subject, string body) =>
        outbox.Enqueue(email, subject, body);

    private string GetFrontEndUrl()
    {
        var frontendUrl = configuration.GetSection("FrontendUrl").Value;
        return $"{frontendUrl}";
    }
}
