using System.Collections.Concurrent;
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
    private static readonly ConcurrentDictionary<string, string> TemplateCache = new(
        StringComparer.Ordinal
    );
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

        var messageTemplate = await GetTemplate(
            nameof(templateFileReader.ReadEmailConfirmationMessageTemplate),
            templateFileReader.ReadEmailConfirmationMessageTemplate
        );
        var emailSubject = await GetTemplate(
            nameof(templateFileReader.ReadEmailConfirmationEmailSubject),
            templateFileReader.ReadEmailConfirmationEmailSubject
        );

        var emailMessage = messageTemplate
            .Replace("{{firstName}}", userDto.FirstName)
            .Replace("{{lastName}}", userDto.LastName)
            .Replace("{{roleText}}", $" {RolesResourceManager.GetString(roleName, PolishCulture)} ")
            .Replace("{{link}}", link);

        await SendEmail(userDto.Email, emailSubject, emailMessage);
    }

    public async Task SendAccountCreatedMessage(UserDto userDto, string roleName, string password)
    {
        var messageTemplate = await GetTemplate(
            nameof(templateFileReader.ReadAccountCreatedMessageTemplate),
            templateFileReader.ReadAccountCreatedMessageTemplate
        );
        var emailSubject = await GetTemplate(
            nameof(templateFileReader.ReadAccountCreatedEmailSubject),
            templateFileReader.ReadAccountCreatedEmailSubject
        );

        var emailMessage = messageTemplate
            .Replace("{{firstName}}", userDto.FirstName)
            .Replace("{{lastName}}", userDto.LastName)
            .Replace("{{roleText}}", $" {RolesResourceManager.GetString(roleName, PolishCulture)} ")
            .Replace("{{password}}", password);

        await SendEmail(userDto.Email, emailSubject, emailMessage);
    }

    public async Task SendAccountAcceptedMessage(UserDto userDto)
    {
        var messageTemplate = await GetTemplate(
            nameof(templateFileReader.ReadAccountAcceptedMessageTemplate),
            templateFileReader.ReadAccountAcceptedMessageTemplate
        );
        var emailSubject = await GetTemplate(
            nameof(templateFileReader.ReadAccountAcceptedEmailSubject),
            templateFileReader.ReadAccountAcceptedEmailSubject
        );

        var emailMessage = messageTemplate
            .Replace("{{firstName}}", userDto.FirstName)
            .Replace("{{lastName}}", userDto.LastName);

        await SendEmail(userDto.Email, emailSubject, emailMessage);
    }

    public async Task SendPasswordResetMessage(UserDto userDto, string resetCode)
    {
        var messageTemplate = await GetTemplate(
            nameof(templateFileReader.ReadPasswordResetMessageTemplate),
            templateFileReader.ReadPasswordResetMessageTemplate
        );
        var emailSubject = await GetTemplate(
            nameof(templateFileReader.ReadPasswordResetEmailSubject),
            templateFileReader.ReadPasswordResetEmailSubject
        );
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

        var messageTemplate = await GetTemplate(
            nameof(templateFileReader.ReadRequestToSupervisorMessageTemplate),
            templateFileReader.ReadRequestToSupervisorMessageTemplate
        );
        var emailSubject = await GetTemplate(
            nameof(templateFileReader.ReadRequestToSupervisorEmailSubject),
            templateFileReader.ReadRequestToSupervisorEmailSubject
        );

        var emailMessage = messageTemplate
            .Replace("{{cruiseManagerFirstName}}", cruiseManager.FirstName)
            .Replace("{{cruiseManagerLastName}}", cruiseManager.LastName)
            .Replace("{{cruiseManagerEmail}}", cruiseManager.Email)
            .Replace("{{link}}", link);

        await SendEmail(supervisorEmail, emailSubject, emailMessage);
    }

    public async Task SendCruiseConfirmMessage(Cruise cruise, UserDto cruiseManager, string email)
    {
        var (emailSubject, emailMessage) = await BuildCruiseConfirmEmail(
            cruise,
            cruiseManager.FirstName,
            cruiseManager.LastName
        );

        await SendEmail(email, emailSubject, emailMessage);
    }

    public async Task StageCruiseConfirmMessage(
        Cruise cruise,
        CruiseManagerOptionDto cruiseManager,
        string email
    )
    {
        var (emailSubject, emailMessage) = await BuildCruiseConfirmEmail(
            cruise,
            cruiseManager.FirstName,
            cruiseManager.LastName
        );

        outbox.Stage(email, emailSubject, emailMessage);
    }

    private async Task<(string Subject, string Body)> BuildCruiseConfirmEmail(
        Cruise cruise,
        string firstName,
        string lastName
    )
    {
        var messageTemplate = await GetTemplate(
            nameof(templateFileReader.ReadCruiseConfirmedMessageTemplate),
            templateFileReader.ReadCruiseConfirmedMessageTemplate
        );
        var emailSubject = await GetTemplate(
            nameof(templateFileReader.ReadCruiseConfirmedSubject),
            templateFileReader.ReadCruiseConfirmedSubject
        );

        var emailMessage = messageTemplate
            .Replace("{{startDate}}", globalizationService.GetLocalString(cruise.StartDate))
            .Replace("{{endDate}}", globalizationService.GetLocalString(cruise.EndDate))
            .Replace("{{firstName}}", firstName)
            .Replace("{{lastName}}", lastName);

        return (emailSubject, emailMessage);
    }

    private static async Task<string> GetTemplate(string key, Func<Task<string>> loader)
    {
        if (TemplateCache.TryGetValue(key, out var cached))
            return cached;

        var loaded = await loader();
        TemplateCache.TryAdd(key, loaded);
        return loaded;
    }

    private Task SendEmail(string email, string subject, string body) =>
        outbox.Enqueue(email, subject, body);

    private string GetFrontEndUrl()
    {
        var frontendUrl = configuration.GetSection("FrontendUrl").Value;
        return $"{frontendUrl}";
    }
}
