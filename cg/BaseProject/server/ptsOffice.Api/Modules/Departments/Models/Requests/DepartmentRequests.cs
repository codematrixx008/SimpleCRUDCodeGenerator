using System.ComponentModel.DataAnnotations;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Departments;

/// <summary>
/// Annotated fixed Create input. The HTTP compatibility reader is currently
/// responsible for distinguishing duplicate/unknown properties and token kinds.
/// </summary>
public sealed record CreateDepartmentRequest
{
    [Required(ErrorMessage = "Enter a valid code.")]
    [StringLength(30, ErrorMessage = "Enter a valid code.")]
    public string? Code { get; init; }

    [Required(ErrorMessage = "Enter a name of at most 150 characters.")]
    [StringLength(150, ErrorMessage = "Enter a name of at most 150 characters.")]
    public string? Name { get; init; }

    public bool IsActive { get; init; } = true;

    [StringLength(150, ErrorMessage = "Enter a city name of at most 150 characters.")]
    public string? CityName { get; init; }

    public string? Category { get; init; }
}

/// <summary>Deferred input error, so PATCH still checks record and rowVersion first.</summary>
public sealed record DepartmentInputIssue(
    ApplicationFailureKind Kind, string Message, string? Field = null);

/// <summary>Typed command; no raw JSON or SQL provider types enter the write service.</summary>
public sealed record CreateDepartmentCommand(
    CreateDepartmentRequest Request,
    DepartmentInputIssue? StructureIssue,
    IReadOnlyDictionary<string, string> TokenErrors);

/// <summary>
/// Presence-aware PATCH command. Missing and explicit null are distinct.
/// The input adapter defers structural/token failures until the service has
/// checked the locked record's rowVersion (the existing API precedence).
/// </summary>
public sealed record PatchDepartmentCommand(
    bool IsObject,
    string? ExpectedRowVersion,
    FieldChange<string?> Code,
    FieldChange<string?> Name,
    FieldChange<bool> IsActive,
    FieldChange<string?> CityName,
    FieldChange<string?> Category,
    DepartmentInputIssue? StructureIssue,
    IReadOnlyDictionary<string, string> TokenErrors);
