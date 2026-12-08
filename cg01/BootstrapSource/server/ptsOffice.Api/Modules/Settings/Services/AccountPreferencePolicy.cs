using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Localization;
using ptsOffice.Api.Modules.Notifications;

namespace ptsOffice.Api.Modules.Settings;

/// <summary>Single registry for supported account preference keys and scalar values.
/// The same policy is shared by the HTTP adapter and the SQL query key allowlist.</summary>
public static class AccountPreferencePolicy
{
    public const string QuietHoursKey = "notification.quietHours";
    public const string LanguageKey = "ui.language";
    private static readonly Dictionary<string, string[]> Options = new(StringComparer.Ordinal)
    {
        ["format.date"] = ["default", "dmy", "mdy", "iso"],
        ["format.time"] = ["default", "24h", "12h"],
        ["format.timeZone"] = ["UTC", "Asia/Kolkata", "Europe/London"],
        ["format.numericAlignment"] = ["left", "center", "right"],
        ["grid.density"] = ["compact", "normal", "comfortable"],
        ["grid.verticalAlign"] = ["top", "middle", "bottom"]
    };
    private static readonly HashSet<string> Toggles = ["grid.cellWrap", "grid.horizontalLines", "grid.verticalLines"];
    private static readonly string[] KnownKeys = Options.Keys.Concat(Toggles).Append(LanguageKey).Append(QuietHoursKey).ToArray();
    public static bool IsKnown(string key) => key is LanguageKey or QuietHoursKey || Options.ContainsKey(key) || Toggles.Contains(key);
    public static IReadOnlyList<string> Keys => KnownKeys;

    public static JsonElement Validate(string key, JsonElement value, UiLanguageCatalog languages)
    {
        if (key == LanguageKey && value.ValueKind == JsonValueKind.String && languages.Match(value.GetString()) is string language)
            return JsonSerializer.SerializeToElement(language);
        if (Options.TryGetValue(key, out var options) && value.ValueKind == JsonValueKind.String && options.Contains(value.GetString()))
            return value;
        if (key == QuietHoursKey && value.ValueKind == JsonValueKind.String &&
            (value.GetString() == "off" || NotificationQuietHours.TryParse(value.GetString(), out _, out _)))
            return value;
        if (Toggles.Contains(key) && value.ValueKind is JsonValueKind.True or JsonValueKind.False)
            return value;
        throw new ApiProblem(422, $"Invalid value for preference {key}.");
    }
}
