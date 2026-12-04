using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Settings;

/// <summary>Coordinates account preference operations; no SQL, HTTP or cookie dependency.
/// Dynamic preference values remain registry validated rather than fixed POCO fields.</summary>
public sealed class AccountPreferenceService(
    IAccountPreferenceRepository repository,
    AccountPreferenceWriteParser parser) : IAccountPreferenceService
{
    public Task<PreferencesSnapshot> GetAsync(int userId, CancellationToken ct) => repository.GetAsync(userId, ct);

    public async Task<PreferencesSnapshot> PatchAsync(int userId, JsonElement body, CancellationToken ct)
    {
        var command = parser.Parse(body);
        await repository.Save(userId, command, ct);
        return await repository.GetAsync(userId, ct);
    }

    public async Task<PreferencesSnapshot> ResetAsync(int userId, string key, CancellationToken ct)
    {
        if (!AccountPreferencePolicy.IsKnown(key))
            throw new ApiProblem(404, "Preference not found.");
        await repository.Reset(userId, key, ct);
        return await repository.GetAsync(userId, ct);
    }

    public Task SetLanguageAsync(int userId, string language, CancellationToken ct)
    {
        // UserLanguageService returns 400 for an invalid user-facing language.
        // This still validates trusted internal callers through the same registry.
        return repository.Save(userId, parser.Language(language), ct);
    }
}
