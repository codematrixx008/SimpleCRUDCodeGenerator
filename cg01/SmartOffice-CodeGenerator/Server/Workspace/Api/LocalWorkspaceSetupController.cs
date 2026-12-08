using CodeGenerator.Api.Projects;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

[ApiController]
[Route("api/workspaces/local-setup")]
[ServiceFilter(typeof(WorkspaceAccessFilter))]
public sealed class LocalWorkspaceSetupController(LocalWorkspaceSetupService setup) : ControllerBase
{
    [HttpGet]
    public IActionResult Status() => Ok(setup.Status());

    [HttpPost("validate")]
    public IActionResult Validate(LocalWorkspaceRequest request) => Ok(setup.Validate(request));

    [HttpPost]
    public async Task<IActionResult> Save(LocalWorkspaceRequest request, [FromServices] GenerationMetadataReader reader, CancellationToken ct) =>
        Ok(request.Mode == WorkspaceModes.GenerationOnly ? await setup.SaveOutputAsync(request, reader, ct) : setup.Save(request));

    [HttpPost("select")]
    public IActionResult Select(LocalWorkspaceSelection request) => Ok(setup.Select(request.WorkspaceId));
}

public sealed record LocalWorkspaceSelection(string WorkspaceId);
