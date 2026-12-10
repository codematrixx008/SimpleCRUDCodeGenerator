using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Explicit ISO wire contract; no culture-sensitive conversion or inferred timezone.
internal static class TemporalWriteMetadata
{
    // ISO date-only storage has passed native generated SQL create/update/null
    // roundtrips. Time and local datetime retain their separate acceptance gate.
    internal static bool NativeAccepted(string dataType, string? sqlType, string? kind) =>
        dataType == "date" && sqlType == "date" && kind is null or "date";
    internal static bool Supports(string dataType, string? sqlType, int? scale, string? kind) => (dataType, sqlType, kind) switch
    {
        ("date", "date", null or "date") => true,
        ("time", "time", null or "time") => scale is >= 0 and <= 7,
        ("datetime", "datetime2", "localDateTime") => scale is >= 0 and <= 7,
        _ => false
    };
    internal static bool Supports(GenerationField f) => Supports(f.DataType, f.SqlDataType, f.SqlScale, f.FormSchema?.GetValueOrDefault("ValueKind") as string);
    internal static string[] Formats(GenerationField f)
    {
        if (!Supports(f)) throw new InvalidOperationException("Unsupported temporal wire/storage contract.");
        if (f.DataType == "date") return ["yyyy-MM-dd"];
        var stem = f.DataType == "time" ? "HH:mm" : "yyyy-MM-dd'T'HH:mm";
        return new[] { stem, stem + ":ss" }.Concat(Enumerable.Range(1, f.SqlScale!.Value).Select(n => stem + ":ss." + new string('f', n))).ToArray();
    }
}
