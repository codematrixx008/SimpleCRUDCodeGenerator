using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.Notes;

/// <summary>Note use cases; owner authorization is resolved by the HTTP boundary
/// and re-verified by SQL inside the original write transaction.</summary>
public sealed class NoteService(INoteRepository writes, IUtilLog? appLog = null) : INoteService
{
    // Read Operations

    public async Task<NoteRecord> GetAsync(int id, EntityOwner owner, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(NoteService), nameof(GetAsync));
        try { return MethodLogScope.Result<NoteRecord>(scope, await writes.GetAsync(id, owner, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public async Task<NoteRecord> CreateAsync(CreateNoteCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(NoteService), nameof(CreateAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<NoteRecord>(scope, await writes.CreateAsync(command, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    public async Task<NoteRecord> PatchAsync(PatchNoteCommand command, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(NoteService), nameof(PatchAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            return MethodLogScope.Result<NoteRecord>(scope, await writes.PatchAsync(command, ct));
        }
        catch (Exception error) { scope?.Failed(error); throw; }
    }
}
