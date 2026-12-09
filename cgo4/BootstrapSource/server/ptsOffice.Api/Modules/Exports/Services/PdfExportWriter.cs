using System.ComponentModel;
using System.Diagnostics;
using System.Net;
using System.Text;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Exports;

/// <summary>Renders a static, escaped HTML table with the configured headless Chromium executable.</summary>
internal sealed class PdfExportWriter(IConfiguration configuration) : IDisposable
{
    private const int RowsPerTable = 250;
    private readonly DirectoryInfo directory = Directory.CreateTempSubdirectory("pts-grid-export-");
    private string HtmlPath => Path.Combine(directory.FullName, "table.html");

    internal async Task WriteTable(IReadOnlyList<ExportColumn> columns, IAsyncEnumerable<object[]> rows, CancellationToken ct)
    {
        await using var html = new StreamWriter(HtmlPath, append: false, new UTF8Encoding(false));
        var paper = columns.Count > 10 ? "A3" : "A4";
        await html.WriteAsync($$"""
            <!doctype html><html><head><meta charset="utf-8"><title>Grid export</title>
            <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
            <style>
              @page { size: {{paper}} landscape; margin: 12mm; }
              body { font: 9pt "Noto Sans", "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif; color: #172335; }
              table { border-collapse: collapse; width: 100%; table-layout: fixed; }
              table + table { break-before: page; }
              thead { display: table-header-group; }
              tr { break-inside: avoid; }
              th, td { border: 1px solid #aeb8c5; padding: 3pt; overflow-wrap: anywhere; white-space: pre-wrap; vertical-align: top; }
              th { font-weight: bold; background: #eef1f5; }
            </style></head><body><table><thead><tr>
            """.AsMemory(), ct);
        var header = string.Concat(columns.Select(column =>
            $"<th scope=\"col\">{WebUtility.HtmlEncode(column.Header)}</th>"));
        await html.WriteAsync(header.AsMemory(), ct);
        await html.WriteAsync("</tr></thead><tbody>".AsMemory(), ct);
        var rowCount = 0;
        await foreach (var row in rows.WithCancellation(ct))
        {
            // Bound each table's pagination work. One table spanning tens of
            // thousands of rows makes Chromium retain an enormous layout tree.
            if (rowCount > 0 && rowCount % RowsPerTable == 0)
            {
                await html.WriteAsync(("</tbody></table><table><thead><tr>" + header +
                    "</tr></thead><tbody>").AsMemory(), ct);
            }
            await html.WriteAsync("<tr>".AsMemory(), ct);
            for (var index = 0; index < columns.Count; index++)
                await html.WriteAsync($"<td>{WebUtility.HtmlEncode(ExportText.Format(row[index], columns[index]))}</td>".AsMemory(), ct);
            await html.WriteAsync("</tr>".AsMemory(), ct);
            rowCount++;
        }
        await html.WriteAsync("</tbody></table></body></html>".AsMemory(), ct);
    }

    internal async Task Render(string outputPath, CancellationToken ct)
    {
        var start = new ProcessStartInfo
        {
            FileName = ResolveExecutable(),
            WorkingDirectory = directory.FullName,
            UseShellExecute = false,
            RedirectStandardError = true,
            CreateNoWindow = true
        };
        start.ArgumentList.Add("--headless");
        start.ArgumentList.Add("--disable-background-networking");
        start.ArgumentList.Add("--disable-extensions");
        start.ArgumentList.Add("--disable-dev-shm-usage");
        start.ArgumentList.Add("--no-first-run");
        start.ArgumentList.Add("--no-default-browser-check");
        start.ArgumentList.Add("--no-pdf-header-footer");
        start.ArgumentList.Add("--user-data-dir=" + Path.Combine(directory.FullName, "browser"));
        start.ArgumentList.Add("--print-to-pdf=" + outputPath);
        var document = new UriBuilder { Scheme = Uri.UriSchemeFile, Host = "", Path = HtmlPath };
        start.ArgumentList.Add(document.Uri.AbsoluteUri);

        using var process = new Process { StartInfo = start };
        try
        {
            if (!process.Start())
                throw new InvalidOperationException();
        }
        catch (Exception ex) when (ex is Win32Exception or InvalidOperationException)
        {
            throw new ApiProblem(503, "PDF export requires an available headless Chromium executable. Configure Export:PdfExecutablePath.",
                code: "EXPORT_PDF_UNAVAILABLE");
        }

        var stderr = process.StandardError.ReadToEndAsync();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(120));
        try
        {
            await process.WaitForExitAsync(timeout.Token);
            await stderr;
        }
        catch (OperationCanceledException)
        {
            if (!process.HasExited)
            {
                try
                {
                    process.Kill(entireProcessTree: true);
                }
                catch (InvalidOperationException) { }
            }
            await process.WaitForExitAsync(CancellationToken.None);
            ct.ThrowIfCancellationRequested();
            throw new ApiProblem(504, "PDF generation timed out. Refine the Grid filters.", code: "EXPORT_PDF_TIMEOUT");
        }

        if (process.ExitCode != 0 || !File.Exists(outputPath) || new FileInfo(outputPath).Length == 0)
            throw new ApiProblem(503, "The configured PDF renderer could not generate a file.", code: "EXPORT_PDF_FAILED");
    }

    private string ResolveExecutable()
    {
        if (configuration["Export:PdfExecutablePath"] is { Length: > 0 } configured)
            return configured;

        string[] candidates = OperatingSystem.IsWindows()
            ? [
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe")
              ]
            : [
                "/usr/bin/chromium",
                "/usr/bin/chromium-browser",
                "/usr/bin/google-chrome",
                "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
              ];
        return candidates.FirstOrDefault(File.Exists) ?? "chromium";
    }

    public void Dispose() => directory.Delete(recursive: true);
}
