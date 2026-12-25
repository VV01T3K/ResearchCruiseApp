using System.Text;
using Microsoft.AspNetCore.Http.HttpResults;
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
        MapDeleteAll(group);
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
            .MapDelete("/publications/{publicationId:guid}", Delete)
            .WithName("DeleteCurrentUserPublication")
            .WithSummary("Delete one publication from the current user.")
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSerializableTransaction()
            .RequireAuthorization(AuthorizationPolicies.CurrentUserPublications);
    }

    private static void MapDeleteAll(RouteGroupBuilder group)
    {
        group
            .MapDelete("/publications", DeleteAll)
            .WithName("DeleteAllCurrentUserPublications")
            .WithSummary("Delete all publications from the current user.")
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
        [AsParameters] DeletePublicationRequest request,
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

        var userPublication = await dbContext
            .UserPublications.Include(publication => publication.Publication)
            .FirstOrDefaultAsync(
                publication =>
                    publication.UserId == currentUserId.Value
                    && publication.Publication.Id == request.PublicationId,
                cancellationToken
            );

        if (userPublication is null)
        {
            return TypedResults.NotFound();
        }

        await DeleteUserPublication(userPublication, dbContext, cancellationToken);
        await dbContext.SaveChangesAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task<Results<NoContent, NotFound>> DeleteAll(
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
            .Where(publication => publication.UserId == currentUserId.Value)
            .ToListAsync(cancellationToken);

        if (userPublications.Count == 0)
        {
            return TypedResults.NoContent();
        }

        var publicationIds = userPublications
            .Select(userPublication => userPublication.Publication.Id)
            .Distinct()
            .ToList();

        var referencedByFormA = await dbContext
            .FormAPublications.AsNoTracking()
            .Where(formAPublication => publicationIds.Contains(formAPublication.Publication.Id))
            .Select(formAPublication => formAPublication.Publication.Id)
            .Distinct()
            .ToHashSetAsync(cancellationToken);

        var referencedByOtherUsers = await dbContext
            .UserPublications.AsNoTracking()
            .Where(userPublication =>
                publicationIds.Contains(userPublication.Publication.Id)
                && userPublication.UserId != currentUserId.Value
            )
            .Select(userPublication => userPublication.Publication.Id)
            .Distinct()
            .ToHashSetAsync(cancellationToken);

        dbContext.UserPublications.RemoveRange(userPublications);

        foreach (
            var publication in userPublications
                .Select(userPublication => userPublication.Publication)
                .DistinctBy(publication => publication.Id)
        )
        {
            if (
                !referencedByFormA.Contains(publication.Id)
                && !referencedByOtherUsers.Contains(publication.Id)
            )
            {
                dbContext.Publications.Remove(publication);
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        return TypedResults.NoContent();
    }

    private static async Task DeleteUserPublication(
        UserPublication userPublication,
        ApplicationDbContext dbContext,
        CancellationToken cancellationToken
    )
    {
        var publication = userPublication.Publication;
        dbContext.UserPublications.Remove(userPublication);

        var formAReferences = await dbContext
            .Publications.Where(candidate => candidate.Id == publication.Id)
            .SelectMany(candidate => candidate.FormAPublications)
            .CountAsync(cancellationToken);
        var userReferences = await dbContext
            .Publications.Where(candidate => candidate.Id == publication.Id)
            .SelectMany(candidate => candidate.UserPublications)
            .CountAsync(cancellationToken);

        if (formAReferences == 0 && userReferences == 1)
        {
            dbContext.Publications.Remove(publication);
        }
    }
}
