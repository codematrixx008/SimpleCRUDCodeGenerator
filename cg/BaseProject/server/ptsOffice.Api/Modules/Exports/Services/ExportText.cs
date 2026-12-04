using System.Globalization;

namespace ptsOffice.Api.Modules.Exports;

internal static class ExportText
{
    internal static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;

    internal static string Format(object value, ExportColumn column)
    {
        return value switch
        {
            DBNull => "",
            // SQL style 126 omits an all-zero fraction, but otherwise preserves
            // all three datetime2(3) digits, including trailing zeroes.
            DateTime time when column.DataType == "datetime" => time.ToString(
                time.Millisecond == 0 ? "yyyy-MM-dd'T'HH:mm:ss'Z'" : "yyyy-MM-dd'T'HH:mm:ss.fff'Z'", Invariant),
            DateTime date when column.DataType == "date" => date.ToString("yyyy-MM-dd", Invariant),
            DateTime time => time.ToString("yyyy-MM-dd HH:mm:ss.fff", Invariant),
            DateTimeOffset instant => instant.ToString("yyyy-MM-dd HH:mm:ss.fff zzz", Invariant),
            TimeSpan localTime => localTime.ToString(@"hh\:mm\:ss", Invariant),
            bool flag => flag ? "1" : "0",
            double approximate => approximate.ToString("G6", Invariant).ToLowerInvariant(),
            float approximate => approximate.ToString("G6", Invariant).ToLowerInvariant(),
            IFormattable formatted => formatted.ToString(null, Invariant) ?? "",
            _ => value.ToString() ?? ""
        };
    }
}
