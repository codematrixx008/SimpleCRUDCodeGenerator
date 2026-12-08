using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http.Validation;

namespace ptsOffice.Api.Modules.Roles;

/// <summary>Preserves the established JSON request surface while converting
/// fixed input to typed commands; no JsonElement crosses the service boundary.</summary>
public static class RoleHttpRequestReader
{
    private static MasterDataJsonReader Reader(JsonElement input) =>
        new(input, "role", "code", "name", "isActive", "description", "rowVersion");

    public static CreateRoleCommand Create(JsonElement input)
    {
        var read = Reader(input);
        var code = read.Text("code");
        var name = read.Text("name");
        var active = read.Active();
        var request = new CreateRoleRequest
        {
            Code = code.Value,
            Name = name.Value,
            IsActive = active.IsSpecified ? active.Value : true,
            Description = read.Text("description", allowNull: true).Value
        };
        return new CreateRoleCommand(request, read.State);
    }

    public static PatchRoleCommand Patch(JsonElement input)
    {
        var read = Reader(input);
        var first = read.Text("code");
        var name = read.Text("name");
        var active = read.Active();
        var description = read.Text("description", allowNull: true);
        return new PatchRoleCommand(read.State, read.RowVersion(),
            first, name, active,
            description);
    }
}
