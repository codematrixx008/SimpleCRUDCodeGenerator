using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Discovery;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Models;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

[ApiController]
[Route("api/generation")]
[ServiceFilter(typeof(Ac01GenerationModeFilter))]
public sealed class GenerationController(ProjectGenerationService project, CodeGenerator.Api.Output.Writers.GeneratedProjectZipWriter zipWriter, TargetProjectScanner scanner, DesignComponentGenerationService components) : ControllerBase
{
    [HttpPost("design-schema/preview")]
    public async Task<IActionResult> PreviewDesignSchema(DesignGenerationRequest request, CancellationToken ct)
    {
        try { return Ok(await components.PreviewAsync(request, true, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("design-component/preview")]
    public async Task<IActionResult> PreviewDesignComponent(DesignGenerationRequest request, CancellationToken ct)
    {
        try { return Ok(await components.PreviewAsync(request, false, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("form-schema/preview")]
    [ProducesResponseType<RenderedArtifact>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RenderedArtifact>> Preview(GenerationRequest request, CancellationToken cancellationToken)
    {
        try { return Ok(await project.PreviewAc01SingleAsync("FormSchema", request, cancellationToken)); }
        catch (GenerationException ex)
        {
            var status = ex.Code switch { "STALE_REVISION" or "STALE_PLAN" => 409, "PAGE_NOT_FOUND" => 404, _ => 422 };
            return StatusCode(status, new { code = ex.Code, message = ex.Message });
        }
    }
    [HttpPost("form-tsx/preview")]
    [ProducesResponseType<RenderedArtifact>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RenderedArtifact>> PreviewForm(GenerationRequest request, CancellationToken cancellationToken)
    {
        try { return Ok(await project.PreviewAc01SingleAsync("FormTsx", request, cancellationToken)); }
        catch (GenerationException ex)
        {
            var status = ex.Code switch { "STALE_REVISION" or "STALE_PLAN" => 409, "PAGE_NOT_FOUND" => 404, _ => 422 };
            return StatusCode(status, new { code = ex.Code, message = ex.Message });
        }
    }
    [HttpPost("typescript-model/preview")]
    [ProducesResponseType<RenderedArtifact>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RenderedArtifact>> PreviewModel(GenerationRequest request, CancellationToken cancellationToken)
    {
        try { return Ok(await project.PreviewAc01SingleAsync("TypeScriptModel", request, cancellationToken)); }
        catch (GenerationException ex)
        {
            var status = ex.Code switch { "STALE_REVISION" or "STALE_PLAN" => 409, "PAGE_NOT_FOUND" => 404, _ => 422 };
            return StatusCode(status, new { code = ex.Code, message = ex.Message });
        }
    }
    [HttpPost("grid-schema/preview")]
    [ProducesResponseType<RenderedArtifact>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RenderedArtifact>> PreviewGridSchema(GenerationRequest request, CancellationToken ct)
    {
        try { return Ok(await project.PreviewGridSchemaAsync(request, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("react-list/preview")]
    [ProducesResponseType<RenderedArtifact>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RenderedArtifact>> PreviewList(GenerationRequest request, CancellationToken cancellationToken)
    {
        try { return Ok(await project.PreviewAc01SingleAsync("ReactList", request, cancellationToken)); }
        catch (GenerationException ex)
        {
            var status = ex.Code switch { "STALE_REVISION" or "STALE_PLAN" => 409, "PAGE_NOT_FOUND" => 404, _ => 422 };
            return StatusCode(status, new { code = ex.Code, message = ex.Message });
        }
    }
    [HttpPost("react-detail/preview")]
    [ProducesResponseType<RenderedArtifact>(StatusCodes.Status200OK)]
    public async Task<ActionResult<RenderedArtifact>> PreviewDetail(GenerationRequest request, CancellationToken cancellationToken)
    {
        try { return Ok(await project.PreviewAc01SingleAsync("ReactDetail", request, cancellationToken)); }
        catch (GenerationException ex)
        {
            var status = ex.Code switch { "STALE_REVISION" or "STALE_PLAN" => 409, "PAGE_NOT_FOUND" => 404, _ => 422 };
            return StatusCode(status, new { code = ex.Code, message = ex.Message });
        }
    }
    [HttpPost("dec01-department-react/preview")]
    public async Task<IActionResult> PreviewDec01DepartmentReact(GenerationRequest request, CancellationToken ct)
    {
        try { return Ok(await project.PreviewDec01DepartmentReactAsync(request, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("dec01-department-backend/preview")]
    public async Task<IActionResult> PreviewDec01DepartmentBackend(GenerationRequest request, CancellationToken ct)
    {
        try { return Ok(await project.PreviewDec01DepartmentBackendAsync(request, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("dec01-department-integration/preview")]
    public async Task<IActionResult> PreviewDec01DepartmentIntegration(GenerationRequest request, CancellationToken ct)
    {
        try { return Ok(await project.PreviewDec01DepartmentIntegrationAsync(request, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
        catch (CodeGenerator.Api.Projects.WorkspaceException ex) { return StatusCode(ex.Status, new { code = ex.Code, message = ex.Message }); }
    }

    [HttpPost("dec01-department-integration/download")]
    public async Task<IActionResult> DownloadDec01DepartmentIntegration(DepartmentIntegrationDownloadRequest request, CancellationToken ct)
    {
        try { return File(await project.DownloadDec01DepartmentIntegrationAsync(request, ct), "application/zip", "SmartOffice-HRMS-Department-Review.zip"); }
        catch (GenerationException ex) { return Failure(ex); }
        catch (CodeGenerator.Api.Projects.WorkspaceException ex) { return StatusCode(ex.Status, new { code = ex.Code, message = ex.Message }); }
    }

    [HttpPost("dec01-department-table/preview")]
    public async Task<IActionResult> PreviewDec01DepartmentTable(GenerationRequest request, CancellationToken ct)
    {
        try { return Ok(await project.PreviewDec01DepartmentTableAsync(request, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("dec01-department-metadata/preview")]
    public async Task<IActionResult> PreviewDec01DepartmentMetadata(GenerationRequest request, CancellationToken ct)
    {
        try { return Ok(await project.PreviewDec01DepartmentMetadataAsync(request, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("standard-contract/preview")]
    public async Task<IActionResult> PreviewStandardContract(ModuleGenerationSelection request, CancellationToken ct)
    {
        try { return Ok(await project.PrepareStandardContractAsync(request, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("standard-core/preview")]
    public async Task<IActionResult> PreviewStandardCore(ModuleGenerationSelection request, CancellationToken ct)
    {
        try { return Ok(await project.PreviewStandardCoreAsync(request, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("plan")]
    public async Task<IActionResult> Plan(ProjectGenerationRequest request, CancellationToken ct)
    {
        try { return Ok((await project.ExecuteAsync(request, false, ct)).Plan); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("preview")]
    public async Task<IActionResult> PreviewProject(ProjectGenerationRequest request, CancellationToken ct)
    {
        try { return Ok(await project.ExecuteAsync(request, true, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("download")]
    public async Task<IActionResult> Download(ProjectGenerationRequest request, CancellationToken ct)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(request.ExpectedPlanFingerprint))
                throw new GenerationException("PLAN_REQUIRED", "Preview the file plan before downloading.");
            var result = await project.ExecuteAsync(request, true, ct);
            return File(zipWriter.Create(result, request.OutputMode, ct), "application/zip", "SmartOffice-generated.zip");
        }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("registry/scan")]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public IActionResult Scan(CancellationToken ct)
    {
        try { return Ok(scanner.Scan(ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    [HttpPost("registry/sync-preview")]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public IActionResult SyncPreview(CancellationToken ct) => Scan(ct);

    [HttpPost("registry/apply")]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public IActionResult Apply(RegistryApplyRequest request, CancellationToken ct)
    {
        try { return Ok(scanner.Apply(request, ct)); }
        catch (GenerationException ex) { return Failure(ex); }
    }

    private ObjectResult Failure(GenerationException ex) => StatusCode(ex.Code is "STALE_REVISION" or "STALE_PLAN" ? 409 :
        ex.Code == "PAGE_NOT_FOUND" ? 404 : 422, new { code = ex.Code, message = ex.Message });
}
