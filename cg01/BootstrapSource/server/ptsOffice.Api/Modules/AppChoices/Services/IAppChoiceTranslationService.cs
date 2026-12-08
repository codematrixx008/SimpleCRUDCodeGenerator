namespace ptsOffice.Api.Modules.AppChoices;

public interface IAppChoiceTranslationService
{
    Task<bool> WriteAsync(int id, string requestedLanguage, string? label, CancellationToken ct);
}
