using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.Notes;

/// <summary>Persistence contract for Note.</summary>
public interface INoteRepository
{
    // Read Operations

    Task<NoteRecord> GetAsync(int id, EntityOwner owner, CancellationToken ct);


    // Write Operations

    Task<NoteRecord> CreateAsync(CreateNoteCommand command, CancellationToken ct);

    Task<NoteRecord> PatchAsync(PatchNoteCommand command, CancellationToken ct);
}
