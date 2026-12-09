namespace ptsOffice.Api.Infrastructure.Files;

public interface IFileAssetCleanupRepository
{
    // Read Operations

    Task<bool> KnownReferences(CancellationToken ct);

    Task<IReadOnlyList<FileCleanupCandidate>> Candidates(DateTime cutoff,int limit,int attempts,CancellationToken ct);

    Task<bool> ProveNoRow(string key,CancellationToken ct);


    // Specialized Operations

    Task<Guid?> Claim(int id,DateTime cutoff,int attempts,CancellationToken ct);

    Task Complete(int id,Guid claim,CancellationToken ct);
}
