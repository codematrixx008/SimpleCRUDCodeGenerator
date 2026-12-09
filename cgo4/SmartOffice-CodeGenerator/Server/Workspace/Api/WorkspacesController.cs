using CodeGenerator.Api.Bootstrap;
using CodeGenerator.Api.CodeGeneration.Metadata;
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
    WorkspaceTransactionJournal history, WorkspaceRollbackService rollback, BootstrapOperationStore? bootstrap = null, LocalWorkspaceSetupService? setup = null) : ControllerBase
{
    [HttpPost("validate")]
    public IActionResult Validate(WorkspaceRegistration request) => Ok(workspaces.Validate(request));

    [HttpPost]
    public async Task<IActionResult> Register(WorkspaceRegistration request, [FromServices] GenerationMetadataReader reader, CancellationToken ct) =>
        Ok(request.Mode == WorkspaceModes.GenerationOnly ? await workspaces.RegisterOutputAsync(request, false, reader, ct) : workspaces.Register(request));

    [HttpGet]
    public IActionResult List() => Ok(workspaces.List());

    [HttpGet("{id}")]
    public IActionResult Get(string id) => Ok(workspaces.GetForSession(id));

    [HttpPost("{id}/registry/scan")]
    public IActionResult Scan(string id, CancellationToken ct) => Ok(registry.Scan(id, ct));

    [HttpPost("{id}/registry/apply")]
    public async Task<IActionResult> RegistryApply(string id, WorkspaceRegistryRequest request, CancellationToken ct) =>
        Ok(await registry.ApplyAsync(id, request, ct));

    [HttpGet("{id}/history")]
    public IActionResult History(string id)
    {
        var workspace = workspaces.GetForSession(id);
        if (WorkspaceModes.IsOutput(workspace))
        {
            var active=setup?.Status().ActiveWorkspace;
            if(active?.WorkspaceId!=workspace.WorkspaceId || active.Revision!=workspace.Revision) throw new WorkspaceException("STALE_WORKSPACE","Select the active output workspace before reviewing history.",409);
            return Ok(history.List(workspace).Select(j => new HistoryEntry(j.TransactionId, j.State, j.StartedUtc, j.Receipt, j.RollbackOf, j.Scope)).OrderByDescending(j => j.StartedUtc));
        }
        var copy = bootstrap?.List(workspace) ?? [];
        var ordinary = copy.Any(operation => operation.Pending) ? Array.Empty<WorkspaceJournal>() : history.List(workspace);
        var entries = ordinary.Select(j => new HistoryEntry(j.TransactionId, j.State, j.StartedUtc, j.Receipt, j.RollbackOf, j.Scope)).ToList();
        foreach (var operation in copy)
        {
            var receipt = operation.State is "Committed" or "RollingBack" or "RolledBack"
                ? new WorkspaceReceipt(operation.OperationId, "Committed", operation.Files.Length - 2, 0, 0, 0, "NotRequested: verified BaseProject copy", operation.CommittedUtc ?? operation.UpdatedUtc) : null;
            entries.Add(new(operation.OperationId, operation.State, operation.StartedUtc, receipt, null, "BootstrapCopy"));
            if (operation.State == "RolledBack") entries.Add(new(operation.RollbackId!, "Committed", operation.UpdatedUtc, BootstrapRollback.Receipt(operation), operation.OperationId, "BootstrapRollback"));
        }
        if (!copy.Any(operation => operation.Pending) && workspace.Mode == "Existing" &&
            BootstrapPortableReceipt.ReadCommitted(workspace.RootPath, workspace.EffectiveProjectId) is { } imported &&
            !copy.Any(operation => operation.OperationId == imported.OperationId))
        {
            // An imported receipt is evidence, not permission to roll back a different root.
            entries.Add(new(imported.OperationId, "Imported", imported.StartedUtc,
                new WorkspaceReceipt(imported.OperationId, "Committed", imported.SourceFiles, 0, 0, 0,
                    "Imported portable initialization history (read-only)", imported.StartedUtc), null, "BootstrapImported"));
        }
        return Ok(entries.OrderByDescending(entry => entry.StartedUtc));
    }

    private sealed record HistoryEntry(string TransactionId, string State, DateTimeOffset StartedUtc, WorkspaceReceipt? Receipt, string? RollbackOf, string? Scope);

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
