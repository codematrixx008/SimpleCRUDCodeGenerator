using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.CodeGeneration.Api;

public sealed record GenerateProjectRequest(string ExpectedRevision);
public sealed record GenerateModuleRequest(int PageId, string ExpectedRevision);

[ApiController]
[Route("api/generation")]
public sealed class GenerationController(GenerationMetadataReader reader, ModuleCodeGenerator engine, PrivateOutputWriter writer, ProjectCodeGenerator project) : ControllerBase
{
    [HttpGet("project-scope")]
    [ServiceFilter(typeof(GeneratedOutputLocalReadFilter))]
    public async Task<ActionResult<ProjectScopeSummary>> ProjectScope(CancellationToken ct)
    {
        try { return Ok(ProjectCodeGenerator.Summarize(await reader.ReadProjectAsync(ct))); }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
    }

    [HttpPost("generate-project")]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public async Task<ActionResult<CoreGenerationResult>> GenerateProject(GenerateProjectRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.ExpectedRevision)) return BadRequest(new { message = "Refresh the committed project scope first." });
        try { return Ok(await project.GenerateAsync(await reader.ReadProjectAsync(ct), request.ExpectedRevision, ct)); }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
        catch (IOException) { return Problem("Cannot write the private output directory. Check server logs and folder permissions.", statusCode: 500); }
        catch (UnauthorizedAccessException) { return Problem("Cannot write the private output directory. Check folder permissions.", statusCode: 500); }
    }

    [HttpPost("generate")]
    [ServiceFilter(typeof(MetadataWriteFilter))] // local development only; writes disk, not SQL
    public async Task<ActionResult<CoreGenerationResult>> Generate(GenerateModuleRequest request, CancellationToken ct)
    {
        if (request.PageId <= 0 || string.IsNullOrWhiteSpace(request.ExpectedRevision))
            return BadRequest(new { message = "Select a saved Main Page and Final Save before generation." });
        try
        {
            var snapshot = await reader.ReadAsync(request.PageId, ct);
            var doc = snapshot.Layout.Document;
            var page = doc.AppPages.Single();
            var revision = doc.Revisions.GetValueOrDefault(request.PageId.ToString(System.Globalization.CultureInfo.InvariantCulture));
            if (revision is null || !string.Equals(revision, request.ExpectedRevision, StringComparison.Ordinal))
                return Conflict(new { message = "Committed design changed. Reopen or refresh the saved Page before generation." });
            if (page.PageID != request.PageId || !page.IsActive || !snapshot.Table.IsStandardGridSource ||
                !doc.AppLayoutMappings.Any(x => x.PageID == request.PageId && x.ParentLayoutID is null && x.LayoutType == "Page"))
                return BadRequest(new { message = "Phase 03 supports active Standard CRUD Main Pages only." });
            IReadOnlyList<GeneratedFile> files;
            string[] notes;
            string moduleKey;
            int expectedCount;
            if (page.CrudModuleID is int moduleId)
            {
                var rendered = await engine.RenderOrdinaryModuleAsync(snapshot, moduleId, ct);
                files = rendered.Files; notes = rendered.Notes;
                moduleKey = rendered.Plan.Modules.Single().Identity.ModuleKey;
                expectedCount = 15 + 8 * rendered.Plan.Pages.Length;
            }
            else
            {
                var model = ModuleCodeGenerator.WithRepositoryNotes(GenerationMetadataBuilder.Build(snapshot, request.PageId));
                ModuleCodeGenerator.EnsureStandardOnly(model);
                files = await engine.RenderAsync(model, ct);
                notes = model.ReviewNotes; moduleKey = model.ModuleKey; expectedCount = 23;
            }
            if (files.Count != expectedCount) throw new InvalidOperationException("Unexpected Standard CRUD artifact inventory.");
            var reviewCodes = notes.Select(GenerationReviewPolicy.BlockingCode).OfType<string>().Distinct().ToArray();
            return Ok(await writer.WriteAsync(request.PageId, revision, moduleKey, files, notes, reviewCodes, ct));
        }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
        catch (IOException) { return Problem("Cannot write the private output directory. Check server logs and folder permissions.", statusCode: 500); }
        catch (UnauthorizedAccessException) { return Problem("Cannot write the private output directory. Check folder permissions.", statusCode: 500); }
    }
}
