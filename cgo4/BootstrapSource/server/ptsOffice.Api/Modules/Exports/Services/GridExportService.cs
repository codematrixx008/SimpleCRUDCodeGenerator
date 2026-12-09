using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Localization;
using ptsOffice.Api.Modules.Grids;

namespace ptsOffice.Api.Modules.Exports;
internal sealed record GeneratedExportFile(string FileName, string ContentType, Stream Content)
{
    public long Length => Content.Length;
}

public sealed class GridExportService(IGridExportRowSource rowSource, UiLanguageCatalog languages, IOptions<GridQueryOptions> options, IConfiguration configuration, IUtilLog? appLog = null)
{
    internal async Task<GeneratedExportFile> Generate(GridExportCriteria request, int userId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(GridExportService), nameof(Generate));
        try
        {
            var limit = Math.Clamp(options.Value.MaxExportRows, 1, 50000);
            var path = Path.GetTempFileName();
            try
            {
                var mime = request.Format switch
                {
                    "csv" => "text/csv;charset=utf-8",
                    "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    _ => "application/pdf"
                };
                var translated = request.HeaderLanguage is { } language ? languages.GridHeaders(request.GridId, language) : null;
                using (var pdf = request.Format == "pdf" ? new PdfExportWriter(configuration) : null)
                {
                    // Header selection remains in the application layer. The data adapter
                    // retains the original result-set, projection and row-limit checks.
                    await rowSource.ReadAsync(request, userId, limit,
                        (id, name) => translated is null ? name : translated.GetValueOrDefault(id.ToString(ExportText.Invariant)),
                        async (columns, rows) =>
                        {
                            switch (request.Format)
                            {
                                case "csv":
                                    await CsvExportWriter.Write(path, columns, rows, ct);
                                    break;
                                case "xlsx":
                                    await XlsxExportWriter.Write(path, columns, rows, ct);
                                    break;
                                default:
                                    await pdf!.WriteTable(columns, rows, ct);
                                    break;
                            }
                        }, ct);
                    if (pdf is not null)
                        await pdf.Render(path, ct);
                }

                ct.ThrowIfCancellationRequested();
                var fileStem = GridExportCatalog.TryGet(request.GridId, out var capability)
                    ? capability.FileStem : $"grid-{request.GridId}";
                return MethodLogScope.Result<GeneratedExportFile>(_methodLog, new($"{fileStem}.{request.Format}", mime, new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete, 64 * 1024, FileOptions.Asynchronous | FileOptions.DeleteOnClose)));
            }
            catch
            {
                File.Delete(path);
                throw;
            }
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }
}
