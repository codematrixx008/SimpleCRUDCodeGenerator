using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Output.Models;

public sealed record WorkspacePreviewRequest(string WorkspaceId, int WorkspaceRevision, ProjectGenerationRequest Generation);
public sealed record WorkspaceChange(string ChangeId, string ArtifactId, string RelativePath, string Status,
    string? CurrentHash, string GeneratedHash, string? CurrentContent, string GeneratedContent,
    string? MergedContent, string? BaselineContent, string[]? RequiredChangeIds = null, string ContentKind = "Text", string Operation = "Write", string? GroupId = null);
public sealed record WorkspaceChangeSet(string PreviewId, string WorkspaceId, int WorkspaceRevision,
    string Fingerprint, string PlanFingerprint, DateTimeOffset ExpiresUtc, IReadOnlyList<WorkspaceChange> Changes,
    IReadOnlyList<GenerationDiagnostic> Diagnostics, string? Scope = null,
    CodeGenerator.Api.CodeGeneration.Output.ProjectChangeGroup[]? Groups = null);
public sealed record WorkspaceResolution(string ChangeId, string Choice, string? MergedContent = null);
public sealed record WorkspaceResolveRequest(string WorkspaceId, string PreviewId, string Fingerprint, WorkspaceResolution Resolution);
public sealed record WorkspaceApplyRequest(string WorkspaceId, string PreviewId, string Fingerprint,
    string TransactionId, string[] SelectedChangeIds, WorkspaceResolution[] Resolutions);
public sealed record WorkspaceReceipt(string TransactionId, string State, int Created, int Updated, int Skipped,
    int Conflicted, string BuildStatus, DateTimeOffset CompletedUtc, int Retired = 0);
public sealed record WorkspaceRollbackRequest(string TransactionId, string Fingerprint, string RollbackId, string[]? SelectedPaths = null);
public sealed record WorkspaceRollbackPreview(string TransactionId, string Fingerprint, string[] Paths, string[] Conflicts, bool SupportsSelection = false);
