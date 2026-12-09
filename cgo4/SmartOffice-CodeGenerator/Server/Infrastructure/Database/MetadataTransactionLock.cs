using Dapper;
using Microsoft.Data.SqlClient;

namespace CodeGenerator.Api.Repositories;

/// <summary>Serializes application metadata writers with the hierarchy migrations.</summary>
internal static class MetadataTransactionLock
{
    public static async Task AcquireAsync(SqlConnection connection, SqlTransaction transaction,
        CancellationToken cancellationToken)
    {
        const string sql = """
            DECLARE @Result INT;

            EXEC @Result = sys.sp_getapplock
                @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
                @LockMode = N'Exclusive',
                @LockOwner = N'Transaction',
                @LockTimeout = 10000;

            SELECT @Result;
            """;

        var result = await connection.ExecuteScalarAsync<int>(new CommandDefinition(
            sql, transaction: transaction, cancellationToken: cancellationToken));

        if (result < 0)
            throw new MetadataConflictException();
    }
}
