using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http.Validation;

namespace ptsOffice.Api.Modules.Cities;

/// <summary>Preserves the established JSON request surface while converting
/// fixed input to typed commands; no JsonElement crosses the service boundary.</summary>
public static class CityHttpRequestReader
{
    private static MasterDataJsonReader Reader(JsonElement input) =>
        new(input, "city", "code", "name", "isActive", "stateId");

    public static CreateCityCommand Create(JsonElement input)
    {
        var read = Reader(input);
        var code = read.Text("code");
        var name = read.Text("name");
        var active = read.Active();
        var request = new CreateCityRequest
        {
            Code = code.Value,
            Name = name.Value,
            IsActive = active.IsSpecified ? active.Value : true,
            StateId = read.RequiredParentId("stateId").Value
        };
        return new CreateCityCommand(request, read.State);
    }

    public static PatchCityCommand Patch(JsonElement input)
    {
        var read = Reader(input);
        var first = read.Text("code");
        var name = read.Text("name");
        var active = read.Active();
        var parent = read.ParentId("stateId");
        return new PatchCityCommand(read.State, first, name, active, parent);
    }
}
