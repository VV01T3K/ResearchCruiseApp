using System.Text;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Domain.Entities;
using ResearchCruiseApp.Infrastructure.Api;
using ResearchCruiseApp.Infrastructure.Identity.Permissions;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Api.Users;

public static class PublicationsEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        MapGet(group);
        MapImport(group);
        MapDelete(group);
    }

    private static void MapGet(RouteGroupBuilder group)
    {
        group
            .MapGet("/publications", Get)
            .WithName("GetCurrentUserPublications")
            .WithSummary("Get the current user's publications.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .RequireAuthorization(AuthorizationPolicies.CurrentUserPublications);
    }

    private static void MapImport(RouteGroupBuilder group)
    {
        group
            .MapPost("/publications/import", Import)
            .WithName("ImportCurrentUserPublications")
            .WithSummary("Import publications for the current user.")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithRequestValidation<ImportPublicationRequest[]>()
            .WithSerializableTransaction()
            .RequireAuthorization(AuthorizationPolicies.CurrentUserPublications);
    }

    private static void MapDelete(RouteGroupBuilder group)
    {
        group
            .MapDelete("/publications", Delete)
            .WithName("DeleteCurrentUserPublications")
            .WithSummary("Delete the given publications from the current user.")
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSerializableTransaction()
            .RequireAuthorization(AuthorizationPolicies.CurrentUserPublications);
    }

    private static async Task<Results<Ok<List<PublicationResponse>>, NotFound>> Get(
        CurrentUserService currentUserService,
        ApplicationDbContext dbContext,
        CancellationToken cancellationToken
    )
    {
        var currentUserId = currentUserService.GetId();
        if (currentUserId is null)
        {
            return TypedResults.NotFound();
        }

        var publications = await dbContext
            .UserPublications.AsNoTracking()
            .Include(userPublication => userPublication.Publication)
            .Where(publication => publication.UserId == currentUserId.Value)
            .ToListAsync(cancellationToken);

        return TypedResults.Ok(
            publications
                .Select(userPublication => PublicationResponse.From(userPublication.Publication))
                .ToList()
        );
    }

    private static async Task<Results<Ok<ImportPublicationsResponse>, NotFound>> Import(
        ImportPublicationRequest[] requests,
        CurrentUserService currentUserService,
        ApplicationDbContext dbContext,
        CancellationToken cancellationToken
    )
    {
        var currentUserId = currentUserService.GetId();
        if (currentUserId is null)
        {
            return TypedResults.NotFound();
        }

        var titles = requests.Select(request => request.Title).Distinct().ToList();

        var linkedPublicationIds = await dbContext
            .UserPublications.Where(userPublication => userPublication.UserId == currentUserId)
            .Select(userPublication => userPublication.Publication.Id)
            .ToHashSetAsync(cancellationToken);
        var existingPublications = (
            await dbContext
                .Publications.Where(publication => titles.Contains(publication.Title))
                .ToListAsync(cancellationToken)
        )
            .OrderByDescending(publication => linkedPublicationIds.Contains(publication.Id))
            .DistinctBy(DatabaseEqualityKey)
            .ToDictionary(DatabaseEqualityKey);

        var alreadyAddedPublications = new HashSet<Publication>();
        var imported = 0;

        foreach (var request in requests)
        {
            var candidate = request.ToEntity();
            if (!alreadyAddedPublications.TryGetValue(candidate, out var publication))
            {
                publication = existingPublications.GetValueOrDefault(DatabaseEqualityKey(candidate))
                    ?? candidate;
            }

            if (
                alreadyAddedPublications.Add(publication)
                && !linkedPublicationIds.Contains(publication.Id)
            )
            {
                publication.UserPublications.Add(
                    new UserPublication { UserId = currentUserId.Value }
                );
                if (publication.Id == Guid.Empty)
                    await dbContext.Publications.AddAsync(publication, cancellationToken);
                imported++;
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        return TypedResults.Ok(
            new ImportPublicationsResponse(imported, requests.Length - imported)
        );
    }

    // SQL Server compares these columns case-insensitively and ignores trailing spaces.
    private static (
        string?,
        string?,
        string?,
        string?,
        string?,
        string?,
        string?
    ) DatabaseEqualityKey(Publication publication)
    {
        static string? Normalize(string? value) =>
            value?.Normalize(NormalizationForm.FormC).TrimEnd().ToUpperInvariant();

        return (
            Normalize(publication.Category),
            Normalize(publication.Doi),
            Normalize(publication.Authors),
            Normalize(publication.Title),
            Normalize(publication.Magazine),
            Normalize(publication.Year),
            Normalize(publication.MinisterialPoints)
        );
    }

    private static async Task<Results<NoContent, NotFound>> Delete(
        [FromBody] Guid[] publicationIds,
        CurrentUserService currentUserService,
        ApplicationDbContext dbContext,
        CancellationToken cancellationToken
    )
    {
        var currentUserId = currentUserService.GetId();
        if (currentUserId is null)
        {
            return TypedResults.NotFound();
        }

        var userPublications = await dbContext
            .UserPublications.Include(userPublication => userPublication.Publication)
            .Where(userPublication =>
                userPublication.UserId == currentUserId.Value
                && publicationIds.Contains(userPublication.Publication.Id)
            )
            .ToListAsync(cancellationToken);
        var ownedPublicationIds = userPublications
            .Select(userPublication => userPublication.Publication.Id)
            .ToList();

        var unusedPublications = await dbContext
            .Publications.Where(publication =>
                ownedPublicationIds.Contains(publication.Id)
                && !publication.FormAPublications.Any()
                && publication.UserPublications.All(other => other.UserId == currentUserId.Value)
            )
            .ToListAsync(cancellationToken);

        dbContext.UserPublications.RemoveRange(userPublications);
        dbContext.Publications.RemoveRange(unusedPublications);

        await dbContext.SaveChangesAsync(cancellationToken);
        return TypedResults.NoContent();
    }
}
