using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using ResearchCruiseApp.Infrastructure.Persistence;
using Sentry;

namespace ResearchCruiseApp.Infrastructure.Sentry;

// Reads settings, counts and sizes only. Sent as a transaction, because a new Sentry issue can send emails.
internal sealed class StartupInfoReporter(IServiceScopeFactory scopeFactory, IHub hub)
    : BackgroundService
{
    private static readonly (string Name, string Sql)[] Queries =
    [
        (
            "sql_server",
            """
            SELECT fact.name, fact.value
            FROM sys.databases d
            CROSS APPLY (VALUES
                ('version', CONVERT(nvarchar(128), SERVERPROPERTY('ProductVersion'))),
                ('edition', CONVERT(nvarchar(128), SERVERPROPERTY('Edition'))),
                ('compatibility_level', CONVERT(nvarchar(128), d.compatibility_level)),
                ('collation', d.collation_name COLLATE DATABASE_DEFAULT),
                ('read_committed_snapshot', CONVERT(nvarchar(128), d.is_read_committed_snapshot_on)),
                ('recovery_model', d.recovery_model_desc COLLATE DATABASE_DEFAULT),
                ('app_may_create_tables', CONVERT(nvarchar(128), HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CREATE TABLE'))),
                ('app_may_back_up', CONVERT(nvarchar(128), HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'BACKUP DATABASE')))
            ) fact(name, value)
            WHERE d.database_id = DB_ID()
            """
        ),
        (
            "database_size",
            """
            SELECT CONCAT(LOWER(type_desc), '_', file_id),
                CONCAT(size / 128, ' MB, ', FILEPROPERTY(name, 'SpaceUsed') / 128, ' MB used, limit ',
                    CASE
                        WHEN growth = 0 OR max_size = 0 THEN 'current size'
                        WHEN max_size = -1 THEN 'none'
                        ELSE CONCAT(CONVERT(bigint, max_size) / 128, ' MB')
                    END)
            FROM sys.database_files
            """
        ),
        (
            "disk_space",
            """
            SELECT CONCAT(LOWER(f.type_desc), '_', f.file_id), CONCAT(v.available_bytes / 1048576, ' MB free')
            FROM sys.database_files f
            CROSS APPLY sys.dm_os_volume_stats(DB_ID(), f.file_id) v
            """
        ),
        (
            "backups",
            """
            SELECT 'last_full', COALESCE(CONVERT(nvarchar(30), MAX(backup_finish_date), 126), 'none')
            FROM msdb.dbo.backupset
            WHERE database_name = DB_NAME() AND type = 'D'
            """
        ),
        (
            "tables",
            """
            SELECT t.name, CONCAT(
                SUM(CASE WHEN p.index_id IN (0, 1) AND a.type = 1 THEN p.rows ELSE 0 END), ' rows, ',
                SUM(a.total_pages) * 8, ' KB')
            FROM sys.tables t
            JOIN sys.partitions p ON p.object_id = t.object_id
            JOIN sys.allocation_units a
                ON a.container_id = CASE a.type WHEN 2 THEN p.partition_id ELSE p.hobt_id END
            GROUP BY t.name
            """
        ),
        (
            "stored_files",
            """
            SELECT kind, CONCAT(COUNT(size), ' files, ', COALESCE(SUM(size), 0) / 1024, ' KB, largest ',
                COALESCE(MAX(size), 0) / 1024, ' KB')
            FROM (
                SELECT 'contract_scans' AS kind, DATALENGTH(FileContent) AS size FROM ContractFiles
                UNION ALL SELECT 'permission_scans', DATALENGTH(ScanContent) FROM Permissions
                UNION ALL SELECT 'research_area_files', DATALENGTH(FileContent) FROM FormAResearchAreaFiles
                UNION ALL SELECT 'photos', DATALENGTH(Content) FROM Photos
            ) files
            GROUP BY kind
            """
        ),
    ];

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!hub.IsEnabled)
            return;

        // Startup log lines wait here as breadcrumbs, and those of seeding can hold emails and passwords.
        using var isolated = hub.PushScope();
        hub.ConfigureScope(scope => scope.ClearBreadcrumbs());
        var report = hub.StartTransaction(
            new TransactionContext("startup-info", "task", isSampled: true)
        );
        // Sentry keeps a transaction's trace data but drops its contexts.
        report.SetData("backend.processors", Environment.ProcessorCount);
        report.SetData(
            "backend.memory_mb",
            GC.GetGCMemoryInfo().TotalAvailableMemoryBytes / 1024 / 1024
        );
        await using var scope = scopeFactory.CreateAsyncScope();
        var connectionString = scope
            .ServiceProvider.GetRequiredService<ApplicationDbContext>()
            .Database.GetConnectionString();
        foreach (var (name, sql) in Queries)
        {
            foreach (var (fact, value) in await Read(connectionString, sql, stoppingToken))
                report.SetData($"{name}.{fact}", value);
        }
        report.Finish();
    }

    private static async Task<Dictionary<string, object?>> Read(
        string? connectionString,
        string sql,
        CancellationToken cancellationToken
    )
    {
        var facts = new Dictionary<string, object?>();
        try
        {
            await using var connection = new SqlConnection(connectionString);
            await connection.OpenAsync(cancellationToken);
            await using var command = new SqlCommand(sql, connection);
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
                facts[reader.GetString(0)] = reader[1];
        }
        catch (Exception exception)
        {
            // The database account may lack a permission, and an exception escaping a BackgroundService stops the app.
            facts["unavailable"] =
                $"{exception.GetType().Name} {(exception as SqlException)?.Number}";
        }
        return facts;
    }
}
