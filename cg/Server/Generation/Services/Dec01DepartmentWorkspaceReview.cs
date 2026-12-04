using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

public sealed record DepartmentWorkspaceReviewRequest(string WorkspaceId, int WorkspaceRevision,
    int PageId, int ChildTabId, string ExpectedRevision, string ExpectedFingerprint);

public sealed record DepartmentWorkspaceReviewEntry(string RelativePath, string Ownership,
    string Status, string? CurrentHash, string ProposedHash, bool CanApply = false);

public sealed record DepartmentWorkspaceReviewResult(string WorkspaceId, int WorkspaceRevision,
    string IntegrationFingerprint, IReadOnlyList<DepartmentWorkspaceReviewEntry> Entries,
    string WorkspaceFingerprint = "", bool RequiresCompleteInstall = false);

/// <summary>Read-only exact-path inventory; the server recomputes it before a separate approved Apply.</summary>
public static class Dec01DepartmentWorkspaceReview
{
    public static DepartmentWorkspaceReviewResult Inspect(WorkspaceContext workspace,
        DepartmentIntegrationReviewResult review, string expectedFingerprint, Func<string, string?> readHash,
        CancellationToken ct, IReadOnlyDictionary<string, string?>? tracked = null)
    {
        if (WorkspaceTargetContract.IsBaseProject(workspace.TargetContract) || !WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract) || workspace.Mode != "Existing")
            throw new WorkspaceException("HRMS_REVIEW_TARGET", "Select an existing Dec01 HRMS workspace.", 409);
        if (string.IsNullOrWhiteSpace(expectedFingerprint) || review.Fingerprint != expectedFingerprint)
            throw new GenerationException("STALE_PLAN", "Rebuild the Department integration review before comparing the workspace.");
        if (review.Artifacts.Count != 29 || review.Artifacts.Select(a => a.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != 29 ||
            review.Artifacts.Count(a => a.ArtifactType == "SharedRegistrationReview") != 3 ||
            review.Artifacts.Count(a => a.ArtifactType == "ProtectedSourceCopy") != 1 ||
            review.Artifacts.Count(a => Dec01DepartmentReactReview.AllowsPath(a.RelativePath)) != 14 ||
            review.Artifacts.Count(a => Dec01DepartmentBackendReview.AllowsPath(a.RelativePath)) != 11)
            throw new GenerationException("DEC01_INTEGRATION_SCOPE", "Expected the complete exact-path Department review.");
        var entries = new List<DepartmentWorkspaceReviewEntry>();
        foreach (var artifact in review.Artifacts)
        {
            ct.ThrowIfCancellationRequested();
            var shared = artifact.ArtifactType == "SharedRegistrationReview";
            var protectedCopy = artifact.ArtifactType == "ProtectedSourceCopy";
            if ((shared && (artifact.RelativePath == Dec01DepartmentIntegrationReview.PopupPath ||
                           !Dec01DepartmentIntegrationReview.AllowsReferencePath(artifact.RelativePath))) ||
                (protectedCopy && artifact.RelativePath != Dec01DepartmentIntegrationReview.PopupPath) ||
                (!shared && !protectedCopy && !Dec01DepartmentReactReview.AllowsPath(artifact.RelativePath) &&
                 !Dec01DepartmentBackendReview.AllowsPath(artifact.RelativePath)) ||
                WorkspaceSourceReader.Hash(artifact.Bytes()) != artifact.ContentHash)
                throw new GenerationException("DEC01_INTEGRATION_SCOPE", "Invalid review artifact: " + artifact.RelativePath);
            var current = readHash(artifact.RelativePath);
            var status = current == artifact.ContentHash ? "AlreadyMatches" : shared
                ? current is null ? "SharedMissing" : current == artifact.OriginalHash ? "SharedBaseMatch" : "SharedModified"
                : protectedCopy ? current is null ? "ProtectedMissing" : "ProtectedModified"
                : current is null ? "GeneratedMissing" : tracked is not null && tracked.TryGetValue(artifact.RelativePath, out var previous) && previous == current
                    ? "GeneratedUpdate" : "UntrackedDifferent";
            entries.Add(new(artifact.RelativePath, shared ? "SharedRegistration" : protectedCopy ? "ProtectedSource" : "GeneratedCandidate",
                status, current, artifact.ContentHash,
                status is "GeneratedMissing" or "GeneratedUpdate" or "ProtectedMissing" or "SharedBaseMatch"));
        }
        var ordered = entries.OrderBy(x => x.RelativePath, StringComparer.Ordinal).ToArray();
        return new(workspace.WorkspaceId, workspace.Revision, review.Fingerprint, ordered,
            CodeGenerator.Api.Generation.Planners.GenerationPlanner.Fingerprint(new { workspace.WorkspaceId, workspace.Revision,
                workspace.EffectiveProjectId, Integration = review.Fingerprint, Entries = ordered }),
            ordered.Any(e => e.Status is "GeneratedMissing" or "ProtectedMissing" or "SharedBaseMatch"));
    }
}
