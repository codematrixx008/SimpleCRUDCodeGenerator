namespace ptsOffice.Api.Modules.Settings;

/// <summary>Persistence contract for AccountPreference.</summary>
public interface IAccountPreferenceRepository
{
    // Read Operations

    Task<PreferencesSnapshot> GetAsync(int id, CancellationToken ct);


    // Write Operations

    Task Save(int userId, PatchAccountPreferencesCommand changes, CancellationToken ct);

    Task Reset(int userId, string key, CancellationToken ct);
}
