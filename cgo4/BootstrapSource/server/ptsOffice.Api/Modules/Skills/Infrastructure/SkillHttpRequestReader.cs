using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http.Validation;

namespace ptsOffice.Api.Modules.Skills;

/// <summary>Preserves the established JSON request surface while converting
/// fixed input to typed commands; no JsonElement crosses the service boundary.</summary>
public static class SkillHttpRequestReader
{
    private static MasterDataJsonReader Reader(JsonElement input) =>
        new(input, "skill", "code", "name", "isActive", "applicationAreas");

    public static CreateSkillCommand Create(JsonElement input)
    {
        var read = Reader(input);
        var code = read.Text("code");
        var name = read.Text("name");
        var active = read.Active();
        var request = new CreateSkillRequest
        {
            Code = code.Value,
            Name = name.Value,
            IsActive = active.IsSpecified ? active.Value : true,
            ApplicationAreas = read.Areas().Value ?? []
        };
        return new CreateSkillCommand(request, read.State);
    }

    public static PatchSkillCommand Patch(JsonElement input)
    {
        var read = Reader(input);
        var first = read.Text("code");
        var name = read.Text("name");
        var active = read.Active();
        var areas = read.Areas();
        return new PatchSkillCommand(read.State, first, name, active, areas);
    }
}
