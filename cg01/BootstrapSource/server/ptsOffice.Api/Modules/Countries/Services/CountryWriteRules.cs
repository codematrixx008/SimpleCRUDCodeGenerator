using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Countries;

/// <summary>Module-owned pure input rules, keeping the legacy parser's
/// first-error and normalization ordering. No SQL/HTTP/provider coupling.</summary>
internal static class CountryWriteRules
{
    private static readonly string[] Fields = ["isoCode", "name", "isActive"];

    internal static CountryWrite Create(CreateCountryCommand command)
    {
        command.Input.ThrowIfInvalid(Fields);
        var req = command.Request;
        return Validate(new CountryWrite(req.IsoCode!, req.Name!, req.IsActive));
    }

    internal static CountryWrite Patch(CountryDto current, PatchCountryCommand command)
    {
        command.Input.ThrowIfInvalid(Fields);
        return Validate(new CountryWrite(command.IsoCode.IsSpecified ? command.IsoCode.Value! : current.IsoCode,
            command.Name.IsSpecified ? command.Name.Value! : current.Name,
            command.IsActive.IsSpecified ? command.IsActive.Value : current.IsActive));
    }

    private static CountryWrite Validate(CountryWrite values)
    {
        var request = new CreateCountryRequest
        {
            IsoCode = values.IsoCode,
            Name = values.Name,
            IsActive = values.IsActive
        };
        MasterDataScalarRules.Validate(request, nameof(CreateCountryRequest.IsoCode), "isoCode");
        MasterDataScalarRules.Validate(request, nameof(CreateCountryRequest.Name), "name");
        return values with { IsoCode = values.IsoCode.ToUpperInvariant() };
    }
}
