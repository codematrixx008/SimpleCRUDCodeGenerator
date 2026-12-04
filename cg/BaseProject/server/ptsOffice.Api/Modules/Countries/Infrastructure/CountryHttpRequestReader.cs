using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http.Validation;

namespace ptsOffice.Api.Modules.Countries;

/// <summary>Preserves the established JSON request surface while converting
/// fixed input to typed commands; no JsonElement crosses the service boundary.</summary>
public static class CountryHttpRequestReader
{
    private static MasterDataJsonReader Reader(JsonElement input) =>
        new(input, "country", "isoCode", "name", "isActive");

    public static CreateCountryCommand Create(JsonElement input)
    {
        var read = Reader(input);
        var code = read.Text("isoCode");
        var name = read.Text("name");
        var active = read.Active();
        var request = new CreateCountryRequest
        {
            IsoCode = code.Value,
            Name = name.Value,
            IsActive = active.IsSpecified ? active.Value : true
        };
        return new CreateCountryCommand(request, read.State);
    }

    public static PatchCountryCommand Patch(JsonElement input)
    {
        var read = Reader(input);
        var first = read.Text("isoCode");
        var name = read.Text("name");
        var active = read.Active();
        return new PatchCountryCommand(read.State, first, name, active);
    }
}
