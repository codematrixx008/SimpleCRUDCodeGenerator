using CodeGenerator.Api.Bootstrap;
using CodeGenerator.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

[ApiController]
[Route("api/workspaces/{id}/bootstrap")]
[ServiceFilter(typeof(WorkspaceAccessFilter))]
public sealed class WorkspaceBootstrapController(BootstrapLifecycleService bootstrap) : ControllerBase
{
    [HttpPost("prepare")]
    public async Task<IActionResult> Prepare(string id, CancellationToken ct) => Ok(await bootstrap.PrepareAsync(id, ct));
    [HttpGet("plans/{planId}/files")]
    public IActionResult Files(string id, string planId) => Ok(bootstrap.Files(id, planId));
    [HttpGet("plans/{planId}/files/{fileId:int}")]
    public IActionResult Content(string id, string planId, int fileId) => Ok(bootstrap.Content(id, planId, fileId));
    [HttpGet("plans/{planId}/files/{fileId:int}/download")]
    public IActionResult DownloadFile(string id, string planId, int fileId) => File(bootstrap.DownloadFile(id, planId, fileId, out var name), "application/octet-stream", name);
    [HttpGet("plans/{planId}/download")]
    public IActionResult Download(string id, string planId, CancellationToken ct) => File(bootstrap.Download(id, planId, ct), "application/zip", "SmartOffice-AR03-BaseProject.zip");
    [HttpPost("start")]
    public async Task<IActionResult> Start(string id, BootstrapStartRequest request, CancellationToken ct) => Accepted(await bootstrap.StartAsync(id, request, ct));
    [HttpGet("active")]
    public IActionResult Active(string id) => Ok(new { operation = bootstrap.ActiveOperation(id) });
    [HttpGet("operations/{operationId}")]
    public IActionResult Status(string id, string operationId) => Ok(bootstrap.Status(id, operationId));
    [HttpPost("operations/{operationId}/cancel")]
    public IActionResult Cancel(string id, string operationId) => Ok(bootstrap.Cancel(id, operationId));
    [HttpPost("recover")]
    public async Task<IActionResult> Recover(string id, CancellationToken ct) => Accepted(await bootstrap.RecoverAsync(id, ct));
}
