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

public sealed record FreshModelPreviewRequest(string WorkspaceId, int WorkspaceRevision, int? PageId = null, string Scope = "Page", GenerationOnlyIntent? OutputIntent = null);

[ApiController]
[Route("api/generation/fresh-models")]
[ServiceFilter(typeof(WorkspaceAccessFilter))]
public sealed class FreshModelPreviewController(LocalWorkspaceSetupService setup, WorkspaceService workspaces,
    FreshWorkspaceLifecycle lifecycle, WorkspaceChangeApplyService apply, WorkspacePreviewService previews, WorkspacePreviewCache cache) : ControllerBase
{
    [HttpPost("preview")]
    public async Task<IActionResult> Preview(FreshModelPreviewRequest request, CancellationToken ct)
    {
        if (request.OutputIntent is not null) throw new WorkspaceException("OUTPUT_GENERATION_NOT_ENABLED", "Use the dedicated output-preview endpoint for Generation Only.", 409);
        if (request.Scope is not ("Page" or "Project") || request.Scope == "Page" && request.PageId is not > 0 ||
            request.Scope == "Project" && request.PageId is not null)
            return BadRequest(new { message = "Specify Project scope without PageId, or a positive committed PageId for Page scope." });
        var workspace = RequireActive(request);
        try
        {
            var result = request.Scope == "Project" ? await lifecycle.PreviewProjectAsync(workspace, ct) :
                await lifecycle.PreviewAsync(workspace, request.PageId!.Value, ct);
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

    [HttpPost("output-scope")]
    public async Task<IActionResult> OutputScope(FreshModelPreviewRequest request, [FromServices] GenerationMetadataReader reader,
        [FromServices] WorkspaceStore store, CancellationToken ct)
    {
        WorkspaceContext Active()
        {
            var active = setup.Status().ActiveWorkspace;
            if (active is null || !WorkspaceModes.IsOutput(active) || active.WorkspaceId != request.WorkspaceId || active.Revision != request.WorkspaceRevision ||
                request.Scope != "Project" || request.PageId is not null)
                throw new WorkspaceException("STALE_WORKSPACE", "Select an active Generation Only workspace and Project scope.", 409);
            return active;
        }
        var workspace = Active();
        var baseline = new GenerationOnlyWorkspaceState(store).Read(workspace);
        try
        {
            var snapshot = await reader.ReadProjectAsync(ct);
            Active();
            return Ok(GenerationOnlyScope.Plan(snapshot, baseline.Fingerprints, baseline.PublishedPageIds, request.OutputIntent ?? new()));
        }
        catch (InvalidOperationException ex) { return UnprocessableEntity(new { code = "OUTPUT_SCOPE", message = ex.Message }); }
        catch (Microsoft.Data.SqlClient.SqlException) { return Conflict(new { code = "OUTPUT_METADATA_UNAVAILABLE", message = "Committed metadata could not be read. Verify the metadata database and retry." }); }
    }

    // Output preview has its own approval purpose; Real Project Apply remains gated.
    [HttpPost("output-preview")]
    public async Task<IActionResult> OutputPreview(FreshModelPreviewRequest request,
        [FromServices] GenerationOnlyOutputLifecycle output, CancellationToken ct)
    {
        WorkspaceContext Active()
        {
            var active = setup.Status().ActiveWorkspace;
            if (active is null || !WorkspaceModes.IsOutput(active) || active.WorkspaceId != request.WorkspaceId || active.Revision != request.WorkspaceRevision ||
                request.Scope != "Project" || request.PageId is not null)
                throw new WorkspaceException("STALE_WORKSPACE", "Select an active Generation Only workspace and Project scope.", 409);
            return workspaces.GetForSession(request.WorkspaceId, request.WorkspaceRevision);
        }
        var workspace = Active();
        try
        {
            var result = await output.PreviewAsync(workspace.WorkspaceId,workspace.Revision,request.OutputIntent ?? new(),ct);
            Active();
            return Ok(result);
        }
        catch (MetadataValidationException ex) { return UnprocessableEntity(new { code = "CG_REBUILD_METADATA", message = ex.Message }); }
        catch (InvalidOperationException ex) { return UnprocessableEntity(new { code = "OUTPUT_PREVIEW", message = ex.Message }); }
        catch (Microsoft.Data.SqlClient.SqlException) { return Conflict(new { code = "OUTPUT_METADATA_UNAVAILABLE", message = "Committed metadata could not be read. Verify the metadata database and retry." }); }
    }

    [HttpPost("output-action")]
    public IActionResult OutputAction(OutputActionRequest request,[FromServices] GenerationOnlyOutputLifecycle output,[FromServices] WorkspaceOutputActions actions)
    {
        var workspace=output.Active(request.WorkspaceId,request.WorkspaceRevision);
        if(request.Action=="Capabilities") return Ok(actions.Capabilities(workspace));
        if(request.Action is "FilePath" or "OpenContainingFolder")
        {
            if(request.PreviewId is null || request.Fingerprint is null || request.ChangeId is null)
                throw new WorkspaceException("OUTPUT_SELECTION","Select an approved output file.");
            var file=output.FilePath(workspace.WorkspaceId,request.PreviewId,request.Fingerprint,request.ChangeId);
            if(request.Action=="FilePath") return Ok(new { fullPath=file });
            actions.Open(workspace,request.Action,file);
            return Ok(new { launched=true });
        }
        actions.Open(workspace,request.Action);
        return Ok(new { launched=true });
    }

    [HttpPost("output-resolve")]
    public async Task<IActionResult> ResolveOutput(WorkspaceResolveRequest request,[FromServices] GenerationOnlyOutputLifecycle output,CancellationToken ct) =>
        Ok(await output.ResolveAsync(request,ct));

    [HttpPost("output-publish")]
    public async Task<IActionResult> PublishOutput(WorkspaceApplyRequest request, [FromServices] GenerationOnlyOutputLifecycle output, CancellationToken ct) =>
        Ok(await output.PublishAsync(request,ct));

    [HttpPost("output-download")]
    public IActionResult DownloadOutput(OutputDownloadRequest request, [FromServices] GenerationOnlyOutputLifecycle output, CancellationToken ct)
    {
        var file=output.Export(request.WorkspaceId,request.PreviewId,request.Fingerprint,request.ChangeId,request.SelectedChangeIds,ct);
        return File(file.Bytes,request.ChangeId is null?"application/zip":"application/octet-stream",file.Name);
    }

    [HttpPost("apply")]
    public async Task<IActionResult> Apply(WorkspaceApplyRequest request, CancellationToken ct) => Ok(await apply.ApplyAsync(request, ct, freshOnly: true));

    [HttpPost("resolve")]
    public async Task<IActionResult> Resolve(WorkspaceResolveRequest request, CancellationToken ct)
    {
        var retained = cache.Get(request.PreviewId, request.WorkspaceId, request.Fingerprint);
        if (!retained.IsFresh) throw new WorkspaceException("FRESH_PREVIEW_REQUIRED", "Generate a fresh preview.");
        RequireActive(new(request.WorkspaceId, retained.Workspace.Revision, retained.FreshPageId, retained.FreshProject ? "Project" : "Page"));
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

public sealed record OutputDownloadRequest(string WorkspaceId,string PreviewId,string Fingerprint,string? ChangeId=null,string[]? SelectedChangeIds=null);

public sealed record OutputActionRequest(string WorkspaceId,int WorkspaceRevision,string Action,string? PreviewId=null,string? Fingerprint=null,string? ChangeId=null);
