using System.ComponentModel.DataAnnotations;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.PhoneNumbers;

/// <summary>Annotated fixed Create shape. The existing strict JSON reader remains
/// the authoritative compatibility validator until MVC 400/422 parity is proven.
/// It rejects missing booleans/IDs; attributes alone cannot detect missing bools.</summary>
public sealed record CreatePhoneRequest
{
    [Range(1, int.MaxValue)]
    public int EmployeeId { get; init; }

    [Required]
    [StringLength(60)]
    public string PhoneType { get; init; } = string.Empty;

    public bool Dial { get; init; }

    [Required]
    [StringLength(60)]
    public string FullPhone { get; init; } = string.Empty;

    [StringLength(500)]
    public string Remarks { get; init; } = string.Empty;
}

/// <summary>Typed application command; never carries raw JSON or SQL providers.</summary>
public sealed record CreatePhoneCommand(
    int EmployeeId,
    string PhoneType,
    bool Dial,
    string FullPhone,
    string Remarks);

/// <summary>PATCH uses explicit presence; omitted fields are not written.</summary>
public sealed record PatchPhoneCommand(
    FieldChange<int> EmployeeId,
    FieldChange<string> PhoneType,
    FieldChange<bool> Dial,
    FieldChange<string> FullPhone,
    FieldChange<string> Remarks);
