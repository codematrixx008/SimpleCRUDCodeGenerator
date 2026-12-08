using System.Text;

namespace ptsOffice.Api.Modules.Exports;

internal static class CsvExportWriter
{
    internal static async Task Write(string path, IReadOnlyList<ExportColumn> columns,
        IAsyncEnumerable<object[]> rows, CancellationToken ct)
    {
        await using var output = new StreamWriter(path, append: false, new UTF8Encoding(encoderShouldEmitUTF8Identifier: true));
        await output.WriteAsync(string.Join(',', columns.Select(column => Quote(column.Header))).AsMemory(), ct);
        await foreach (var row in rows.WithCancellation(ct))
        {
            var values = new string[columns.Count];
            for (var index = 0; index < values.Length; index++)
            {
                var text = ExportText.Format(row[index], columns[index]);
                var first = text.TrimStart();
                if (first.Length > 0 && first[0] is '=' or '+' or '-' or '@')
                    text = "'" + text;
                values[index] = Quote(text);
            }
            await output.WriteAsync(("\r\n" + string.Join(',', values)).AsMemory(), ct);
        }
    }

    private static string Quote(string value) => "\"" + value.Replace("\"", "\"\"") + "\"";
}
