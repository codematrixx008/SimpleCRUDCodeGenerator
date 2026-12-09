using System.ComponentModel.DataAnnotations;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Addresses;

/// <summary>Annotated fixed Create shape. The existing strict JSON reader remains
/// the authoritative compatibility validator until MVC 400/422 parity is proven.
/// It rejects missing booleans/IDs; attributes alone cannot detect missing bools.</summary>
public sealed record CreateAddressRequest
{
    [Range(1, int.MaxValue)]
    public int EntityTypeId { get; init; }

    [Required]
    [StringLength(64)]
    public string EntityId { get; init; } = string.Empty;

    [Required]
    [StringLength(60)]
    [RegularExpression("^(Mailing|Business|Home|Other)$")]
    public string AddressType { get; init; } = string.Empty;

    [Required]
    [StringLength(2000)]
    public string CompleteAddress { get; init; } = string.Empty;

    public bool Map { get; init; }
}

/// <summary>Typed application command; never carries raw JSON or SQL providers.</summary>
public sealed record CreateAddressCommand(
    int EntityTypeId,
    string EntityId,
    string AddressType,
    string CompleteAddress,
    bool Map);

/// <summary>PATCH uses explicit presence; omitted fields are not written.</summary>
public sealed record PatchAddressCommand(
    FieldChange<int> EntityTypeId,
    FieldChange<string> EntityId,
    FieldChange<string> AddressType,
    FieldChange<string> CompleteAddress,
    FieldChange<bool> Map);
