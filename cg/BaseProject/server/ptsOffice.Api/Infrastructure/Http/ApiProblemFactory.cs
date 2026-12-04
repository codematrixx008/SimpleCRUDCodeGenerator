namespace ptsOffice.Api.Infrastructure.Http;

/// <summary>
/// Builds the existing API field-validation error shape without changing
/// status, message, error-key casing, optional code, or issue details.
/// </summary>
internal static class ApiProblemFactory
{
    internal static ApiProblem Field(
        string field,
        string message,
        string? code = null,
        IReadOnlyList<ApiIssue>? issues = null)
        => new(422, message, new Dictionary<string, string> { [field] = message }, code, issues);
}
