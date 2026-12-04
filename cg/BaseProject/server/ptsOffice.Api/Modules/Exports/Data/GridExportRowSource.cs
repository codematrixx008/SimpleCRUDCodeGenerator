using System.Runtime.CompilerServices;
using Microsoft.Data.SqlClient;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Grids;

namespace ptsOffice.Api.Modules.Exports;

/// <summary>
/// Adapts the original SQL multi-result export stream to provider-neutral
/// column descriptors and asynchronously consumed rows. Owns no connection:
/// GridRepository.ReadExport retains its connection/reader until consume completes.
/// </summary>
public sealed class GridExportRowSource(IGridExportReader grids) : IGridExportRowSource
{
    public Task ReadAsync(GridExportCriteria request, int userId, int limit,
        Func<int, string, string?> preferredHeader,
        Func<IReadOnlyList<ExportColumn>, IAsyncEnumerable<object[]>, Task> consume,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(preferredHeader);
        ArgumentNullException.ThrowIfNull(consume);
        return grids.ReadExport(request, userId, limit, async reader =>
        {
            var columns = new List<ExportColumn>();
            while (await reader.ReadAsync(cancellationToken))
            {
                var id = reader.GetInt32(0);
                var name = reader.GetString(1);
                var header = preferredHeader(id, name);
                if (string.IsNullOrEmpty(header))
                    header = reader.GetString(2);
                columns.Add(new(id, header, reader.GetString(3)));
            }

            if (columns.Count == 0 || !await reader.NextResultAsync(cancellationToken) || reader.FieldCount != columns.Count)
                throw new ApiProblem(502, "Invalid Grid export result.", code: "EXPORT_RESULT_INVALID");
            for (var index = 0; index < columns.Count; index++)
                if (reader.GetName(index) != columns[index].Id.ToString(ExportText.Invariant))
                    throw new ApiProblem(502, "Grid export projection does not match its metadata.", code: "EXPORT_RESULT_INVALID");

            // One open reader, consumed to completion while the SQL command is alive.
            await consume(columns, ReadRows(reader, limit, cancellationToken));
        }, cancellationToken);
    }

    private static async IAsyncEnumerable<object[]> ReadRows(SqlDataReader reader, int limit,
        [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var count = 0;
        var row = new object[reader.FieldCount];
        while (await reader.ReadAsync(cancellationToken))
        {
            if (++count > limit)
                throw new ApiProblem(422, $"Export row limit exceeded ({limit}). Refine the Grid filters.", code: "EXPORT_ROW_LIMIT");
            // Writers consume the row before advancing the reader.
            reader.GetValues(row);
            yield return row;
        }
    }
}
