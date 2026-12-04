namespace ptsOffice.Api.Modules.AppChoices;

/// <summary>Persistence contract for AppChoiceTranslation.</summary>
public interface IAppChoiceTranslationRepository
{
    // Write Operations

    Task<bool> Write(int id, string code, string? label, CancellationToken ct);
}
