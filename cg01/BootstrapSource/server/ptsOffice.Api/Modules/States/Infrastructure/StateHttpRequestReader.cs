using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http.Validation;

namespace ptsOffice.Api.Modules.States;

/// <summary>Preserves the established JSON request surface while converting
/// fixed input to typed commands; no JsonElement crosses the service boundary.</summary>
public static class StateHttpRequestReader
{
    private static MasterDataJsonReader Reader(JsonElement input) =>
        new(input, "state", "code", "name", "isActive", "countryId");

    public static CreateStateCommand Create(JsonElement input)
    {
        var read = Reader(input);
        var code = read.Text("code");
        var name = read.Text("name");
        var active = read.Active();
        var request = new CreateStateRequest
        {
            Code = code.Value,
            Name = name.Value,
            IsActive = active.IsSpecified ? active.Value : true,
            CountryId = read.RequiredParentId("countryId").Value
        };
        return new CreateStateCommand(request, read.State);
    }

    public static PatchStateCommand Patch(JsonElement input)
    {
        var read = Reader(input);
        var first = read.Text("code");
        var name = read.Text("name");
        var active = read.Active();
        var parent = read.ParentId("countryId");
        return new PatchStateCommand(read.State, first, name, active, parent);
    }
}
