using System.Text.Json;

namespace ptsOffice.Api.Modules.Employees;

/// <summary>
/// HTTP-only legacy contract adapter. EmployeeWriteParser owns the original
/// 35-field allowlist, duplicate/unknown rejection, exact scalar formats,
/// required/default handling and 422 issue envelope during migration.
/// No business service/repository accepts JsonElement after this boundary.
/// </summary>
public static class EmployeeHttpRequestReader
{
    public static CreateEmployeeCommand Create(JsonElement input) =>
        new(EmployeeChanges.FromValidatedColumns(EmployeeWriteParser.Parse(input, patch: false)));

    public static PatchEmployeeCommand Patch(JsonElement input)
    {
        var changes = EmployeeChanges.FromValidatedColumns(EmployeeWriteParser.Parse(input, patch: true));
        // Parsing is deliberately performed BEFORE rowVersion extraction,
        // matching the old Repository.Save evaluation order.
        var version = input.TryGetProperty("rowVersion", out var token) &&
                      token.ValueKind == JsonValueKind.String ? token.GetString() : null;
        return new PatchEmployeeCommand(changes, version);
    }
}
