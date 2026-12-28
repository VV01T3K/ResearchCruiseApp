using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Infrastructure.Api;

public sealed record RevisionResponse(string Revision);

public static class Revisions
{
    public const string StaleMessage =
        "Dane zostały w międzyczasie zmienione w innym oknie lub przez inną osobę, więc nie zapisano zmian. Wprowadzone wartości pozostają na stronie. Odśwież ją, aby wczytać aktualną wersję.";

    public static string ToRevision(this byte[] rowVersion) => Convert.ToBase64String(rowVersion);

    public static bool Matches(this byte[] rowVersion, string? revision) =>
        revision == rowVersion.ToRevision();

    public static ProblemHttpResult StaleRevision() =>
        Error.Conflict(StaleMessage).ToProblemHttpResult();

    internal static Task<Result<CruiseApplication?>> ReadOneRevision(
        this ApplicationDbContext dbContext,
        IQueryable<CruiseApplication> query,
        Guid applicationId,
        CancellationToken cancellationToken
    ) =>
        dbContext.ReadOneRevision(
            () =>
                query.SingleOrDefaultAsync(
                    application => application.Id == applicationId,
                    cancellationToken
                ),
            async application =>
                application is not null
                && !application.RowVersion.Matches(
                    (
                        await dbContext
                            .CruiseApplications.Where(current => current.Id == applicationId)
                            .Select(current => current.RowVersion)
                            .SingleOrDefaultAsync(cancellationToken)
                    )?.ToRevision()
                )
        );

    // Split queries run outside a transaction, so reread when a save lands between them.
    internal static async Task<Result<T>> ReadOneRevision<T>(
        this ApplicationDbContext dbContext,
        Func<Task<T>> read,
        Func<T, Task<bool>> changed
    )
    {
        for (var attempt = 1; ; attempt++)
        {
            var result = await read();
            if (!await changed(result))
                return result;
            if (attempt == 3)
                return Error.Conflict(
                    "Dane zmieniły się podczas wczytywania. Odśwież stronę, aby wczytać aktualną wersję."
                );
            dbContext.ChangeTracker.Clear();
        }
    }
}
