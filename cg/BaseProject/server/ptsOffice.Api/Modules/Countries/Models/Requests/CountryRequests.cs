using System.ComponentModel.DataAnnotations;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Countries;

/// <summary>Annotated fixed Create contract; legacy JSON compatibility remains
/// in the HTTP adapter while exact response and token rules are verified.</summary>
public sealed record CreateCountryRequest
{
    [Required(ErrorMessage = "Enter a valid two-letter ISO code.")]
    [StringLength(2, MinimumLength = 2, ErrorMessage = "Enter a valid two-letter ISO code.")]
    [RegularExpression("^[A-Za-z]{2}$", ErrorMessage = "Enter a valid two-letter ISO code.")]
    public string? IsoCode { get; init; }
    [Required(ErrorMessage = "Enter a name of at most 150 characters.")]
    [StringLength(150, ErrorMessage = "Enter a name of at most 150 characters.")]
    public string? Name { get; init; }

    public bool IsActive { get; init; } = true;
}

public sealed record CreateCountryCommand(CreateCountryRequest Request, MasterDataInputState Input);

/// <summary>Typed sparse changes. An absent member differs from explicit null.</summary>
public sealed record PatchCountryCommand(
    MasterDataInputState Input,
    FieldChange<string?> IsoCode,
    FieldChange<string?> Name,
    FieldChange<bool> IsActive);
