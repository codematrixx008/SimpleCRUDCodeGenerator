using Microsoft.Data.SqlClient;
using ptsOffice.Api.Modules.Exports;

namespace ptsOffice.Api.Modules.Grids;

/// <summary>Infrastructure-only streaming export contract.</summary>
public interface IGridExportReader
{
    Task ReadExport(GridExportCriteria request, int userId, int limit,
        Func<SqlDataReader, Task> consume, CancellationToken ct);
}
