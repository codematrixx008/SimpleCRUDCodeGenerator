using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Localization;

namespace ptsOffice.Api.Modules.Settings;

/// <summary>Bounded dynamic preference protocol: strict keys, existing 400/422 precedence,
/// explicit-null reset, case-sensitive duplicate checks and unchanged scalar normalization.</summary>
public sealed class AccountPreferenceWriteParser(UiLanguageCatalog languages)
{
    public PatchAccountPreferencesCommand Parse(JsonElement body)
    {
        if (body.ValueKind != JsonValueKind.Object)
            throw new ApiProblem(400, "Expected a preference object.");
        var values = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        foreach (var property in body.EnumerateObject())
        {
            if (!AccountPreferencePolicy.IsKnown(property.Name))
                throw new ApiProblem(422, $"Unknown preference: {property.Name}.");
            var value = property.Value.ValueKind == JsonValueKind.Null
                ? property.Value : AccountPreferencePolicy.Validate(property.Name, property.Value, languages);
            if (!values.TryAdd(property.Name, value))
                throw new ApiProblem(400, $"Duplicate preference: {property.Name}.");
        }
        return new PatchAccountPreferencesCommand(values.Select(pair => new AccountPreferenceChange(pair.Key, pair.Value.Clone())).ToArray());
    }

    // Used by the existing typed UI-language endpoint; still flows through the
    // single preference registry and the same SQL write contract.
    public PatchAccountPreferencesCommand Language(string language) => Parse(
        JsonSerializer.SerializeToElement(new Dictionary<string, string>
        {
            [AccountPreferencePolicy.LanguageKey] = language
        }));
}
