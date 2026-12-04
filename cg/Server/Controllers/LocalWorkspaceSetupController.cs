using CodeGenerator.Api.Projects;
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
    public IActionResult Save(LocalWorkspaceRequest request) => Ok(setup.Save(request));

    [HttpPost("select")]
    public IActionResult Select(LocalWorkspaceSelection request) => Ok(setup.Select(request.WorkspaceId));
}

public sealed record LocalWorkspaceSelection(string WorkspaceId);
