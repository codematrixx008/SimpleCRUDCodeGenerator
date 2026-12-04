using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Services;
using Microsoft.AspNetCore.Mvc;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Generation.Services;

namespace CodeGenerator.Api.Controllers;

public sealed record FreshModelPreviewRequest(string WorkspaceId, int WorkspaceRevision, int PageId);

[ApiController]
[Route("api/generation/fresh-models")]
[ServiceFilter(typeof(WorkspaceAccessFilter))]
public sealed class FreshModelPreviewController(LocalWorkspaceSetupService setup, WorkspaceService workspaces,
    FreshWorkspaceLifecycle lifecycle, WorkspaceChangeApplyService apply, WorkspacePreviewService previews, WorkspacePreviewCache cache) : ControllerBase
{
    [HttpPost("preview")]
    public async Task<IActionResult> Preview(FreshModelPreviewRequest request, CancellationToken ct)
    {
        if (request.PageId <= 0) return BadRequest(new { message = "Select a committed page." });
        var workspace = RequireActive(request);
        try
        {
            var result = await lifecycle.PreviewAsync(workspace, request.PageId, ct);
            RequireActive(request); // Reject a selection/revision switch during rendering.
            return Ok(result);
        }
        catch (MetadataValidationException ex)
        {
            return UnprocessableEntity(new { code = "CG_REBUILD_METADATA", message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return UnprocessableEntity(new { code = "CG_REBUILD_PREVIEW", message = ex.Message });
        }
        catch (Microsoft.Data.SqlClient.SqlException ex) when (ex.Number == 207 || ex.Number == 208)
        {
            return Conflict(new { code = "CG_REBUILD_SCHEMA", message = "Application metadata schema is incomplete. Verify the development DB and manually run the required metadata migrations, including 61_AppColumns_Sql_Properties.sql." });
        }
    }

    [HttpPost("apply")]
    public async Task<IActionResult> Apply(WorkspaceApplyRequest request, CancellationToken ct) => Ok(await apply.ApplyAsync(request, ct, freshOnly: true));

    [HttpPost("resolve")]
    public async Task<IActionResult> Resolve(WorkspaceResolveRequest request, CancellationToken ct)
    {
        var retained = cache.Get(request.PreviewId, request.WorkspaceId, request.Fingerprint);
        if (retained.FreshPageId is not int pageId) throw new WorkspaceException("FRESH_PREVIEW_REQUIRED", "Generate a fresh preview.");
        RequireActive(new(request.WorkspaceId, retained.Workspace.Revision, pageId));
        return Ok(await previews.ResolveAsync(request, ct));
    }

    private WorkspaceContext RequireActive(FreshModelPreviewRequest request)
    {
        var active = setup.Status().ActiveWorkspace;
        if (active is null || active.WorkspaceId != request.WorkspaceId || active.Revision != request.WorkspaceRevision)
            throw new WorkspaceException("STALE_WORKSPACE", "Select the active project again before generating.", 409);
        var workspace = workspaces.Get(request.WorkspaceId, request.WorkspaceRevision);
        if (!WorkspaceTargetContract.IsBaseProject(workspace.TargetContract)) throw new WorkspaceException("AR02_TARGET_REQUIRED", "Select a BaseProject-compatible target for the current DbExecutor generation contract.", 409);
        if (workspace.Mode != "Existing") throw new WorkspaceException("PREVIEW_EXISTING_ONLY", "Select an existing SmartOffice target project.", 409);
        return workspace;
    }
}
