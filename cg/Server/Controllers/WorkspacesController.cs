using CodeGenerator.Api.Projects;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

[ApiController]
[Route("api/workspaces")]
[ServiceFilter(typeof(WorkspaceAccessFilter))]
public sealed class WorkspacesController(WorkspaceService workspaces, WorkspaceRegistryService registry,
    WorkspaceTransactionJournal history, WorkspaceRollbackService rollback) : ControllerBase
{
    [HttpPost("validate")]
    public IActionResult Validate(WorkspaceRegistration request) => Ok(workspaces.Validate(request));

    [HttpPost]
    public IActionResult Register(WorkspaceRegistration request) => Ok(workspaces.Register(request));

    [HttpGet]
    public IActionResult List() => Ok(workspaces.List());

    [HttpGet("{id}")]
    public IActionResult Get(string id) => Ok(workspaces.Get(id));

    [HttpPost("{id}/registry/scan")]
    public IActionResult Scan(string id, CancellationToken ct) => Ok(registry.Scan(id, ct));

    [HttpPost("{id}/registry/apply")]
    public async Task<IActionResult> RegistryApply(string id, WorkspaceRegistryRequest request, CancellationToken ct) =>
        Ok(await registry.ApplyAsync(id, request, ct));

    [HttpGet("{id}/history")]
    public IActionResult History(string id) => Ok(history.List(workspaces.Get(id)).Select(j => new
    {
        j.TransactionId,
        j.State,
        j.StartedUtc,
        j.Receipt,
        j.RollbackOf,
        j.Scope
    }));

    [HttpPost("{id}/recover")]
    public async Task<IActionResult> Recover(string id, CancellationToken ct) =>
        Ok(await rollback.RecoverPendingAsync(id, ct));

    [HttpPost("{id}/rollback/preview")]
    public async Task<IActionResult> RollbackPreview(string id, RollbackPreviewRequest request, CancellationToken ct) =>
        Ok(await rollback.PreviewAsync(id, request.TransactionId, ct));

    [HttpPost("{id}/rollback/apply")]
    public async Task<IActionResult> RollbackApply(string id, WorkspaceRollbackRequest request, CancellationToken ct) =>
        Ok(await rollback.ApplyAsync(id, request, ct));
}

public sealed record RollbackPreviewRequest(string TransactionId);
