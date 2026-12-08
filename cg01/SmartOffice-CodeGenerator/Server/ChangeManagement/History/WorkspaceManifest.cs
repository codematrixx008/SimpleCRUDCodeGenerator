namespace CodeGenerator.Api.Projects;

public sealed record ManifestArtifact(string ArtifactId, string RelativePath, string GeneratedHash,
    string AppliedHash, string Ownership, string PlanFingerprint);
public sealed record WorkspaceManifest(int Version, string WorkspaceId, string TargetContract,
    Dictionary<string, ManifestArtifact> Artifacts, bool LegacyManifestBridged = false, string? ProjectId = null);
