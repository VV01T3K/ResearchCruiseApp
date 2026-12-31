using System.Text;
using NeoSmart.Utils;
using ResearchCruiseApp.Api.Applications.Shared;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Identity.Contracts;

namespace ResearchCruiseApp.Infrastructure.Exports;

internal class CsvExporter(
    GlobalizationService globalizationService,
    IdentityService identityService
)
{
    private const string GoogleCalendarCruisesHeader =
        "Subject,Start Date,Start Time,End Date,End Time,Description";
    private const string ExportedCruisesFileName = "Rejsy.csv";
    private const string CsvBase64Prefix = "data:text/csv;base64,";

    public async Task<FileContent> ExportCruisesToGoogleCalendar(
        List<Cruise> cruises,
        CancellationToken cancellationToken = default
    )
    {
        var managerIds = cruises
            .SelectMany(cruise => new[] { cruise.MainCruiseManagerId, cruise.MainDeputyManagerId })
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();
        var managers = await identityService.GetCruiseManagerOptionsByIds(
            managerIds,
            cancellationToken
        );

        var csvContentBuilder = GetGoogleCalendarCruisesBuilder();

        foreach (var cruise in cruises)
        {
            AddGoogleCalendarCruise(csvContentBuilder, cruise, managers);
        }

        var csvContent = csvContentBuilder.ToString();
        var csvContentEncoded = UrlBase64.Encode(Encoding.UTF8.GetBytes(csvContent));

        var file = new FileContent
        {
            Name = ExportedCruisesFileName,
            Content = $"{CsvBase64Prefix}{csvContentEncoded}",
        };
        return file;
    }

    private static StringBuilder GetGoogleCalendarCruisesBuilder()
    {
        var builder = new StringBuilder();
        builder.AppendLine(GoogleCalendarCruisesHeader);
        return builder;
    }

    private void AddGoogleCalendarCruise(
        StringBuilder csvContentBuilder,
        Cruise cruise,
        Dictionary<Guid, CruiseManagerOptionDto> managers
    )
    {
        var localStartTime = globalizationService.GetLocalString(cruise.StartDate);
        var localEndTime = globalizationService.GetLocalString(cruise.EndDate);

        var startDate = localStartTime[..10];
        var startHour = localStartTime[12..17];
        var endDate = localEndTime[..10];
        var endHour = localEndTime[12..17];

        var subject = "Rejs r/v Oceanograf";
        managers.TryGetValue(cruise.MainCruiseManagerId, out var cruiseManager);
        managers.TryGetValue(cruise.MainDeputyManagerId, out var deputyManager);
        var description =
            $"Kierownik główny: {cruiseManager?.FirstName ?? "-"} {cruiseManager?.LastName ?? ""}. "
            + $"Zastępca kierownika głównego: {deputyManager?.FirstName ?? "-"} {deputyManager?.LastName ?? ""}.";

        csvContentBuilder.AppendLine(
            string.Join(
                ",",
                new[] { subject, startDate, startHour, endDate, endHour, description }.Select(
                    EscapeCsvField
                )
            )
        );
    }

    private static string EscapeCsvField(string value) =>
        value.IndexOfAny([',', '"', '\r', '\n']) >= 0
            ? "\"" + value.Replace("\"", "\"\"", StringComparison.Ordinal) + "\""
            : value;
}
