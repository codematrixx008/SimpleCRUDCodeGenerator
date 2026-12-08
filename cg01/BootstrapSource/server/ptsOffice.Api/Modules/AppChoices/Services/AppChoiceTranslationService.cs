using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Localization;

namespace ptsOffice.Api.Modules.AppChoices;

/// <summary>Pure language selection precedes the existing locked SQL translation write.</summary>
public sealed class AppChoiceTranslationService(
    IAppChoiceTranslationRepository writes, UiLanguageCatalog languages)
    : IAppChoiceTranslationService
{
    public Task<bool> WriteAsync(int id, string requestedLanguage, string? label, CancellationToken ct)
    {
        var code = languages.Match(requestedLanguage)
            ?? throw new ApiProblem(400, "Unsupported label language.");
        return writes.Write(id, code, label, ct);
    }
}
