using System.Text.Json;

namespace ptsOffice.Api.Modules.Settings;

public interface IAccountPreferenceService
{
    Task<PreferencesSnapshot> GetAsync(int userId, CancellationToken ct);
    Task<PreferencesSnapshot> PatchAsync(int userId, JsonElement body, CancellationToken ct);
    Task<PreferencesSnapshot> ResetAsync(int userId, string key, CancellationToken ct);
    Task SetLanguageAsync(int userId, string language, CancellationToken ct);
}
