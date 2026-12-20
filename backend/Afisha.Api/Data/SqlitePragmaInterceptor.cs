using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Afisha.Api.Data;

/// <summary>
/// Для каждого открытого SQLite-соединения задаёт ожидание блокировки записи.
/// Это позволяет конкурентным запросам бронирования дождаться завершения транзакции
/// соседа (BEGIN IMMEDIATE), а не падать сразу с SQLITE_BUSY.
/// </summary>
public sealed class SqlitePragmaInterceptor : DbConnectionInterceptor
{
    public override void ConnectionOpened(DbConnection connection, ConnectionEndEventData eventData)
        => Apply(connection);

    public override async Task ConnectionOpenedAsync(
        DbConnection connection, ConnectionEndEventData eventData, CancellationToken cancellationToken = default)
    {
        await using var cmd = connection.CreateCommand();
        cmd.CommandText = "PRAGMA busy_timeout = 15000;";
        await cmd.ExecuteNonQueryAsync(cancellationToken);
    }

    private static void Apply(DbConnection connection)
    {
        using var cmd = connection.CreateCommand();
        cmd.CommandText = "PRAGMA busy_timeout = 15000;";
        cmd.ExecuteNonQuery();
    }
}