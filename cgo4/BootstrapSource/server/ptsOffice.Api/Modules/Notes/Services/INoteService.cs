using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.Notes;

public interface INoteService
{
    // Read Operations

    Task<NoteRecord> GetAsync(int id, EntityOwner owner, CancellationToken ct);

    // Existing write / specialized operations

    Task<NoteRecord> CreateAsync(CreateNoteCommand command, CancellationToken ct);
    Task<NoteRecord> PatchAsync(PatchNoteCommand command, CancellationToken ct);
}
