using System.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Domain;
using ResearchCruiseApp.Infrastructure.Identity;
using ResearchCruiseApp.Infrastructure.Persistence;

namespace ResearchCruiseApp.Infrastructure.Api;

public static class TransactionFilters
{
    // Concurrent check-then-write requests can't both act on old state; the loser gets 409.
    public static RouteHandlerBuilder WithSerializableTransaction(this RouteHandlerBuilder builder)
    {
        return builder
            .AddEndpointFilter<SerializableTransactionFilter>()
            .ProducesProblem(StatusCodes.Status409Conflict);
    }
}

internal sealed class SerializableTransactionFilter(
    ApplicationDbContext dbContext,
    IdentityService identityService,
    IAuthorizationService authorizationService
) : IEndpointFilter
{
    private const int DeadlockVictim = 1205;

    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next
    )
    {
        var httpContext = context.HttpContext;
        var cancellationToken = httpContext.RequestAborted;

        await dbContext.Database.OpenConnectionAsync(cancellationToken);
        try
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync(
                IsolationLevel.Serializable,
                cancellationToken
            );
            // A deadlock aborts the whole transaction, so rolling back to EF's savepoint would only log an error.
            dbContext.Database.AutoSavepointsEnabled = false;
            // Authorization read the roles before this transaction could lock them.
            identityService.ForgetAccessStates();
            var policy = httpContext.GetEndpoint()?.Metadata.GetMetadata<IAuthorizeData>()?.Policy;
            if (
                policy is not null
                && !(
                    await authorizationService.AuthorizeAsync(httpContext.User, httpContext, policy)
                ).Succeeded
            )
            {
                return TypedResults.Forbid();
            }

            var result = await next(context);

            if (Succeeded(result))
            {
                await dbContext.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }

            return result;
        }
        catch (Exception exception)
            when (IsDeadlockVictim(exception) || exception is DbUpdateConcurrencyException)
        {
            return Revisions.StaleRevision();
        }
        finally
        {
            // SQL Server keeps the isolation level on the pooled connection after the transaction ends.
            await dbContext.Database.ExecuteSqlRawAsync(
                "SET TRANSACTION ISOLATION LEVEL READ COMMITTED",
                CancellationToken.None
            );
            await dbContext.Database.CloseConnectionAsync();
        }
    }

    private static bool Succeeded(object? result) =>
        (result is INestedHttpResult nested ? nested.Result : result)
            is not IStatusCodeHttpResult { StatusCode: >= 400 };

    private static bool IsDeadlockVictim(Exception? exception)
    {
        for (; exception is not null; exception = exception.InnerException)
        {
            if (
                exception is SqlException sqlException
                && sqlException.Errors.Cast<SqlError>().Any(error => error.Number == DeadlockVictim)
            )
            {
                return true;
            }
        }

        return false;
    }
}
