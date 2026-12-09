using System.Text.Json;

namespace ptsOffice.Api.Modules.Settings;

/// <summary>External preference snapshot; JSON values are intentional for registry-defined keys.</summary>
public sealed record PreferencesSnapshot(Dictionary<string, JsonElement> Values, string[] Overrides);

/// <summary>Validated operation. JSON is restricted to a known-key, registry-validated value.</summary>
public sealed record AccountPreferenceChange(string Key, JsonElement Value)
{
    public bool IsReset => Value.ValueKind == JsonValueKind.Null;
}

public sealed record PatchAccountPreferencesCommand(IReadOnlyList<AccountPreferenceChange> Changes);
