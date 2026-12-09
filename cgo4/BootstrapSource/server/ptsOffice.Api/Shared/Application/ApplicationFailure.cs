namespace ptsOffice.Api.Shared.Application;

/// <summary>
/// HTTP-independent failure classification for application use cases.
/// Existing ApiProblem exceptions remain supported until each endpoint is migrated.
/// </summary>
public enum ApplicationFailureKind
{
    BadRequest,
    Validation,
    Conflict,
    NotFound,
    Forbidden,
    DependencyUnavailable
}

/// <summary>A stable, transport-neutral validation issue.</summary>
public sealed record ApplicationIssue(
    string Field,
    string Code,
    IReadOnlyDictionary<string, object>? Parameters = null);

/// <summary>
/// An application failure, without an ASP.NET or SQL-provider dependency.
/// The API boundary determines the HTTP status and compatible response shape.
/// </summary>
public sealed class ApplicationFailure : Exception
{
    public ApplicationFailureKind Kind { get; }
    public string? Code { get; }
    public IReadOnlyDictionary<string, string>? Fields { get; }
    public IReadOnlyList<ApplicationIssue>? Issues { get; }

    public ApplicationFailure(
        ApplicationFailureKind kind,
        string message,
        string? code = null,
        IReadOnlyDictionary<string, string>? fields = null,
        IReadOnlyList<ApplicationIssue>? issues = null)
        : base(message)
    {
        Kind = kind;
        Code = code;
        Fields = fields;
        Issues = issues;
    }
}
