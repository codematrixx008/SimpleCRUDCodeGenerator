using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Projects;
using CodeGenerator.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

[ApiController]
[Route("api/generation/workspace")]
[ServiceFilter(typeof(Ac01GenerationModeFilter))]
[ServiceFilter(typeof(WorkspaceAccessFilter))]
public sealed class WorkspaceGenerationController(WorkspacePreviewService previews, WorkspaceChangeApplyService apply,
    WorkspacePreviewCache cache, GeneratedProjectZipWriter writer, WorkspaceService workspaces,
    ProjectGenerationService projects, WorkspaceSourceReader sources, WorkspaceTransactionJournal history,
    DepartmentWorkspaceApplyService departmentApply) : ControllerBase
{
    [HttpPost("preview")]
    public async Task<IActionResult> Preview(WorkspacePreviewRequest request, CancellationToken ct) => Ok(await previews.PreviewAsync(request, ct));

    [HttpPost("dec01-department-review")]
    public async Task<IActionResult> ReviewDepartment(DepartmentWorkspaceReviewRequest request, CancellationToken ct)
    {
        var workspace = workspaces.Get(request.WorkspaceId, request.WorkspaceRevision);
        if (WorkspaceTargetContract.IsBaseProject(workspace.TargetContract) || !WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract) || workspace.Mode != "Existing")
            throw new WorkspaceException("HRMS_REVIEW_TARGET", "Select an existing Dec01 HRMS workspace.", 409);
        var review = await projects.PreviewDec01DepartmentIntegrationAsync(
            new GenerationRequest(request.PageId, request.ChildTabId, request.ExpectedRevision), ct);
        var result = Dec01DepartmentWorkspaceReview.Inspect(workspace, review, request.ExpectedFingerprint,
            path => sources.Read(workspace, path).Hash, ct, DepartmentWorkspaceApplyPolicy.Tracked(history.List(workspace)));
        // Do not return a result for a reconfigured workspace.
        workspaces.Get(request.WorkspaceId, request.WorkspaceRevision);
        return Ok(result);
    }

    [HttpPost("dec01-department-apply")]
    public async Task<IActionResult> ApplyDepartment(DepartmentWorkspaceApplyRequest request, CancellationToken ct) =>
        Ok(await departmentApply.ApplyAsync(request, ct));

    [HttpPost("resolve")]
    public async Task<IActionResult> Resolve(WorkspaceResolveRequest request, CancellationToken ct) => Ok(await previews.ResolveAsync(request, ct));

    [HttpPost("apply")]
    public async Task<IActionResult> Apply(WorkspaceApplyRequest request, CancellationToken ct) => Ok(await apply.ApplyAsync(request, ct));

    [HttpPost("download")]
    public async Task<IActionResult> Download(WorkspaceDownloadRequest request, CancellationToken ct)
    {
        var preview = cache.Get(request.PreviewId, request.WorkspaceId, request.Fingerprint);
        await previews.RevalidateAsync(preview, ct);
        if (preview.RenderedResult is null) throw new WorkspaceException("PREVIEW_OUTPUT", "Generate a fresh preview.");
        var bytes = writer.Create(preview.RenderedResult, preview.Request.Generation.Scope is "SkeletonOnly" or "SkeletonAndModules" ? "CuratedProject" : "GeneratedFilesOnly", ct,
            WorkspaceTargetContract.IsHrmsBase(preview.Workspace.TargetContract) && preview.Workspace.Mode == "New" ? preview.Workspace : null);
        return File(bytes, "application/zip", WorkspaceTargetContract.IsHrmsBase(preview.Workspace.TargetContract) && preview.Workspace.Mode == "New" ? "SmartOffice-HRMS-Base.zip" : "SmartOffice-generated.zip");
    }
}
public sealed record WorkspaceDownloadRequest(string WorkspaceId, string PreviewId, string Fingerprint);
