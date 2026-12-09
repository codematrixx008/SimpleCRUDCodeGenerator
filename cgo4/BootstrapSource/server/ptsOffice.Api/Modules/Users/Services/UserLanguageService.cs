using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Localization;
using ptsOffice.Api.Modules.Settings;

namespace ptsOffice.Api.Modules.Users;

/// <summary>Validates current-account status before language selection or update.
/// Uses the account preference registry, not an independent settings table.</summary>
public sealed class UserLanguageService(
    IUserRepository users, IAccountPreferenceService preferences, UiLanguageCatalog languages) : IUserLanguageService
{
    public async Task<UserLanguageSelection> GetAsync(int userId, CancellationToken ct)
    {
        if (!await users.IsActive(userId, ct))
            return new(false, userId, null);
        var snapshot = await preferences.GetAsync(userId, ct);
        var language = snapshot.Overrides.Contains(AccountPreferencePolicy.LanguageKey) &&
            snapshot.Values.TryGetValue(AccountPreferencePolicy.LanguageKey, out var value)
            ? value.GetString() : null;
        return new(true, userId, language);
    }

    public async Task<UserLanguageUpdate> PutAsync(int userId, string? inputLanguage, CancellationToken ct)
    {
        if (!await users.IsActive(userId, ct))
            return new(false, null);
        var language = languages.Match(inputLanguage) ?? throw new ApiProblem(400, "Unsupported UI language.");
        await preferences.SetLanguageAsync(userId, language, ct);
        return new(true, language);
    }
}
