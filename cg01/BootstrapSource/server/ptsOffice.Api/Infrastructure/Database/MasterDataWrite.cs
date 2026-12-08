using System.Data;
using Dapper;
using Microsoft.Data.SqlClient;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Infrastructure.Database;

internal static class MasterDataWrite
{
    // Employee writes and catalog writes use the same transaction-owned lock.
    // Reference checks and writes stay atomic without reversing table lock order.
    public static async Task Lock(SqlConnection db, IDbTransaction tx, CancellationToken ct)
    {
        var result = await db.ExecuteScalarAsync<int>(new CommandDefinition("""
            DECLARE @Result int;
            EXEC @Result = sys.sp_getapplock @Resource=N'PTS.Office.MasterDataWrite',
                @LockMode=N'Exclusive', @LockOwner=N'Transaction', @LockTimeout=10000;
            SELECT @Result;
            """, transaction: tx, cancellationToken: ct));
        if (result < 0) throw new ApiProblem(409, "The records are being updated. Retry the operation.");
    }

    public static void ValidateId(int id)
    {
        if (id < 1) throw new ApiProblem(400, "Invalid record ID.");
    }
}
