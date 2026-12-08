namespace ptsOffice.Api.Modules.Exports;

/// <summary>
/// Streams registered GridId export columns and rows without exposing SQL/provider types.
/// The consumer must finish before ReadAsync returns; the provider owns the open reader.
/// Each row may be reused for the next iteration and must be consumed before advancing.
/// </summary>
public interface IGridExportRowSource
{
    Task ReadAsync(
        GridExportCriteria request, int userId, int limit,
        Func<int, string, string?> preferredHeader,
        Func<IReadOnlyList<ExportColumn>, IAsyncEnumerable<object[]>, Task> consume,
        CancellationToken cancellationToken);
}
