namespace ptsOffice.Api.Modules.AppChoices;

/// <summary>Pure string normalization and boundary policy for translated labels.
/// HTTP owns the unchanged 422 response; this helper has no HTTP or SQL dependency.
/// </summary>
internal static class AppChoiceTranslationLabels
{
    internal static string? Normalize(string? input) => input?.Trim();
    internal static bool IsValid(string? label) => !string.IsNullOrEmpty(label) && label.Length <= 200;
}
