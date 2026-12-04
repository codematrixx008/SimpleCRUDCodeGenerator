using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Infrastructure.RelatedRecords;

internal static class OwnedRecordInput
{
    public static string Required(string? value, int limit, string field)
    {
        var normalized = value?.Trim();
        return !string.IsNullOrWhiteSpace(normalized) && normalized.Length <= limit
            ? normalized : throw Invalid(field, $"Enter a value of up to {limit} characters.");
    }

    public static byte[] Version(string? value)
    {
        var bytes = new byte[8];
        if (value is null || !Convert.TryFromBase64String(value, bytes, out var length) || length != bytes.Length)
            throw Invalid("rowVersion", "A valid row version is required.");
        return bytes;
    }

    public static ApiProblem Invalid(string field, string message) => ApiProblemFactory.Field(
        field, message, "VALIDATION_FAILED", [new ApiIssue(field, "invalid")]);

    public static ApiProblem Conflict() => new(409, "This record changed. Keep your draft and reload the record before retrying.",
        code: "ROW_VERSION_CONFLICT");
}
