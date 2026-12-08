using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.Net.Http.Headers;

namespace ptsOffice.Api.Modules.Settings;

public static class PreferenceSnapshotVersion
{
    public static EntityTagHeaderValue From(PreferencesSnapshot snapshot)
    {
        var values = new SortedDictionary<string, JsonElement>(snapshot.Values, StringComparer.Ordinal);
        var overrides = snapshot.Overrides.OrderBy(key => key, StringComparer.Ordinal).ToArray();
        var bytes = JsonSerializer.SerializeToUtf8Bytes(new
        {
            values,
            overrides
        });
        var token = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        return new EntityTagHeaderValue("\"prefs-" + token + "\"", isWeak: true);
    }
}
