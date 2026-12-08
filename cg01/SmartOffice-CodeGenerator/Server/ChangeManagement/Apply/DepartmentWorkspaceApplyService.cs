using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

public sealed record DepartmentWorkspaceApplyRequest(DepartmentWorkspaceReviewRequest Review,
    string ExpectedWorkspaceFingerprint, string[] SelectedPaths, string TransactionId);

/// <summary>Simple backup and exact copy using the existing workspace journal and executor.</summary>
public sealed class DepartmentWorkspaceApplyService(WorkspaceService workspaces, WorkspaceLockManager locks,
    ProjectGenerationService projects, WorkspaceSourceReader sources, WorkspaceTransactionJournal journals,
    WorkspaceBackupService backups, WorkspaceTransactionExecutor executor)
{
    public async Task<WorkspaceReceipt> ApplyAsync(DepartmentWorkspaceApplyRequest request, CancellationToken ct)
    {
        var input = request.Review ?? throw new WorkspaceException("DEPARTMENT_SELECTION", "A committed review is required.");
        var workspace = workspaces.Get(input.WorkspaceId, input.WorkspaceRevision);
        using var lease = await locks.AcquireAsync(workspace, ct);
        workspace = workspaces.Get(input.WorkspaceId, input.WorkspaceRevision);
        if (WorkspaceTargetContract.IsBaseProject(workspace.TargetContract) || !WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract) || workspace.Mode != "Existing")
            throw new WorkspaceException("HRMS_REVIEW_TARGET", "Select an existing Dec01 HRMS workspace.", 409);
        executor.RecoverPending(workspace);
        workspace = workspaces.Get(input.WorkspaceId, input.WorkspaceRevision);
        var requestHash = GenerationPlanner.Fingerprint(request);
        var prior = journals.Read(workspace, request.TransactionId);
        if (prior is not null)
        {
            if (prior.Scope == "Department" && prior.RequestHash == requestHash && prior.State == "Committed" && prior.Receipt is not null)
                return prior.Receipt;
            throw new WorkspaceException("TRANSACTION_REPLAY", "Transaction already exists. Compare again with a new operation ID.", 409);
        }
        var review = await projects.PreviewDec01DepartmentIntegrationAsync(
            new GenerationRequest(input.PageId, input.ChildTabId, input.ExpectedRevision), ct);
        if (review.Artifacts.Any(a => a.Diagnostics.Any(d => d.Severity == "error")))
            throw new WorkspaceException("PREVIEW_DIAGNOSTICS", "Resolve generation errors before Apply.");
        workspace = workspaces.Get(input.WorkspaceId, input.WorkspaceRevision);
        var current = Dec01DepartmentWorkspaceReview.Inspect(workspace, review, input.ExpectedFingerprint,
            path => sources.Read(workspace, path).Hash, ct, DepartmentWorkspaceApplyPolicy.Tracked(journals.List(workspace)));
        var writes = DepartmentWorkspaceApplyPolicy.SelectWrites(review, current, request.ExpectedWorkspaceFingerprint, request.SelectedPaths);
        var journal = backups.Prepare(workspace, request.TransactionId, requestHash, writes, scope: "Department");
        executor.Apply(workspace, journal, ct);
        var created = writes.Count(w => w.ExpectedHash is null);
        var receipt = new WorkspaceReceipt(request.TransactionId, "Committed", created, writes.Length - created,
            current.Entries.Count - writes.Length, 0, "NotRequested: source copy only; no SQL execution", DateTimeOffset.UtcNow);
        executor.Commit(workspace, journal, receipt);
        return receipt;
    }
}
