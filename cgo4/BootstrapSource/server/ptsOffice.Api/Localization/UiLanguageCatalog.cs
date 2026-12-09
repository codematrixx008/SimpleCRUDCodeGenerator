using System.Text.Json;

namespace ptsOffice.Api.Localization;

public sealed class UiLanguageCatalog
{
    private readonly string directory = Path.Combine(AppContext.BaseDirectory, "UiCatalog");
    private readonly IReadOnlyDictionary<string, string> languages;
    private readonly Dictionary<string, IReadOnlyDictionary<string, string>> gridLabels = new(StringComparer.OrdinalIgnoreCase);

    public UiLanguageCatalog()
    {
        languages = Read(Path.Combine(directory, "languages.json"));
        foreach (var code in languages.Keys)
            gridLabels[code] = Read(Path.Combine(directory, "locales", code, "grid.json"));
    }

    public string[] Codes => languages.Keys.ToArray();

    public string? Match(string? language) => language is null ? null :
        languages.Keys.FirstOrDefault(code => string.Equals(code, language, StringComparison.OrdinalIgnoreCase));

    public Dictionary<string, string> GridHeaders(int gridId, string language)
    {
        var prefix = gridId.ToString(System.Globalization.CultureInfo.InvariantCulture) + ".";
        return gridLabels[language].Where(pair => pair.Key.StartsWith(prefix, StringComparison.Ordinal))
            .ToDictionary(pair => pair.Key[prefix.Length..], pair => pair.Value, StringComparer.Ordinal);
    }

    private static Dictionary<string, string> Read(string file) =>
        JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(file)) ??
        throw new InvalidOperationException("An application language catalog is invalid.");
}
