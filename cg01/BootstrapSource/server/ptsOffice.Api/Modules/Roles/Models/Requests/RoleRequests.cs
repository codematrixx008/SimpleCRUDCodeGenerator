using System.ComponentModel.DataAnnotations;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Roles;

/// <summary>Annotated fixed Create contract; legacy JSON compatibility remains
/// in the HTTP adapter while exact response and token rules are verified.</summary>
public sealed record CreateRoleRequest
{
    [Required(ErrorMessage = "Enter a valid code.")]
    [StringLength(30, ErrorMessage = "Enter a valid code.")]
    public string? Code { get; init; }
    [Required(ErrorMessage = "Enter a name of at most 150 characters.")]
    [StringLength(150, ErrorMessage = "Enter a name of at most 150 characters.")]
    public string? Name { get; init; }

    public bool IsActive { get; init; } = true;

    [StringLength(500, ErrorMessage = "Enter a description of at most 500 characters.")]
    public string? Description { get; init; }
}

public sealed record CreateRoleCommand(CreateRoleRequest Request, MasterDataInputState Input);

/// <summary>Typed sparse changes. An absent member differs from explicit null.</summary>
public sealed record PatchRoleCommand(
    MasterDataInputState Input,
    string? ExpectedRowVersion,
    FieldChange<string?> Code,
    FieldChange<string?> Name,
    FieldChange<bool> IsActive,
    FieldChange<string?> Description);
