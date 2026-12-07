using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Exact Department pilot ownership. No implicit adoption, broad framework writes or merge.</summary>
public static class DepartmentWorkspaceApplyPolicy
{
    public static bool IsGenerated(string path) => Dec01DepartmentReactReview.AllowsPath(path) || Dec01DepartmentBackendReview.AllowsPath(path);
    public static bool AllowsPath(string path) => IsGenerated(path) || Dec01DepartmentIntegrationReview.AllowsReferencePath(path);

    // History is the existing backup manifest. It records only actual writes, not matching untracked files.
    public static IReadOnlyDictionary<string, string?> Tracked(IEnumerable<WorkspaceJournal> history)
    {
        var tracked = new Dictionary<string, string?>(StringComparer.Ordinal);
        foreach (var journal in history.Where(j => j.State == "Committed").OrderBy(j => j.Receipt?.CompletedUtc ?? j.StartedUtc).ThenBy(j => j.StartedUtc))
        foreach (var operation in journal.Operations.Where(o => IsGenerated(o.RelativePath)))
        {
            if (journal.Scope == "Department") tracked[operation.RelativePath] = operation.AfterHash;
            else tracked.Remove(operation.RelativePath);
        }
        return tracked;
    }

    public static WorkspaceWrite[] SelectWrites(DepartmentIntegrationReviewResult review,
        DepartmentWorkspaceReviewResult current, string fingerprint, string[]? selected)
    {
        if (string.IsNullOrWhiteSpace(fingerprint) || current.WorkspaceFingerprint != fingerprint)
            throw new WorkspaceException("STALE_DEPARTMENT_REVIEW", "Files or generation changed. Compare again before Apply.", 409);
        if (current.Entries.Any(e => !e.CanApply && e.Status != "AlreadyMatches"))
            throw new WorkspaceException("DEPARTMENT_CONFLICT", "Existing untracked, protected or shared edits must be resolved manually. No files changed.", 409);
        if (selected is null || selected.Length == 0 || selected.Distinct(StringComparer.Ordinal).Count() != selected.Length ||
            selected.Any(path => !current.Entries.Any(e => e.RelativePath == path && e.CanApply)))
            throw new WorkspaceException("DEPARTMENT_SELECTION", "Select eligible changed files only.");
        if (current.RequiresCompleteInstall && selected.Length != current.Entries.Count(e => e.CanApply))
            throw new WorkspaceException("DEPARTMENT_SELECTION", "Install all missing Department dependencies together.");
        var artifacts = review.Artifacts.ToDictionary(a => a.RelativePath, StringComparer.Ordinal);
        return current.Entries.Where(e => selected.Contains(e.RelativePath, StringComparer.Ordinal))
            .Select(e => new WorkspaceWrite(e.RelativePath, artifacts[e.RelativePath].Bytes(), e.CurrentHash)).ToArray();
    }
}
