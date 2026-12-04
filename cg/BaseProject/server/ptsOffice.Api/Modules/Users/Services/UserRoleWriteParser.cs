using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Users;

internal static class UserRoleWriteParser
{
    internal static int ParseRoleId(JsonElement input)
    {
        var value = Field(input, "roleId");
        if (value.ValueKind != JsonValueKind.Number || !value.TryGetInt32(out var roleId) || roleId <= 0)
            throw new ApiProblem(422, "Select a valid Role.", new Dictionary<string, string> { { "roleId", "Select a Role." } });
        return roleId;
    }

    internal static int[] ParseAssignmentIds(JsonElement input)
    {
        var value = Field(input, "assignmentIds");
        if (value.ValueKind != JsonValueKind.Array || value.GetArrayLength() > 100)
            throw new ApiProblem(422, "Select valid assignments.");
        var ids = new List<int>();
        foreach (var x in value.EnumerateArray())
        {
            if (x.ValueKind != JsonValueKind.Number || !x.TryGetInt32(out var id))
                throw new ApiProblem(422, "Assignment IDs must be integers.");
            ids.Add(id);
        }
        return ids.ToArray();
    }

    private static JsonElement Field(JsonElement input, string name)
    {
        if (input.ValueKind != JsonValueKind.Object || input.EnumerateObject().Count() != 1 || !input.TryGetProperty(name, out var value))
            throw new ApiProblem(422, "Expected only the " + name + " field.");
        return value;
    }
}
