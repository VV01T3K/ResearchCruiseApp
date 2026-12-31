using ResearchCruiseApp.Domain.Entities;

namespace ResearchCruiseApp.Api.Cruises;

internal static class CruiseConfirmationEmails
{
    public static async Task Send(
        Cruise cruise,
        IEnumerable<CruiseApplication> applications,
        EmailSender emailSender,
        IdentityService identityService,
        CancellationToken cancellationToken = default
    )
    {
        var recipientIds = applications
            .SelectMany(application =>
                new[] { application.FormA!.DeputyManagerId, application.FormA.CruiseManagerId }
            )
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();
        if (recipientIds.Count == 0)
            return;

        var recipients = await identityService.GetCruiseManagerOptionsByIds(
            recipientIds,
            cancellationToken
        );
        foreach (var recipientId in recipientIds)
        {
            if (recipients.TryGetValue(recipientId, out var recipient))
            {
                await emailSender.StageCruiseConfirmMessage(cruise, recipient, recipient.Email);
            }
        }
    }
}
