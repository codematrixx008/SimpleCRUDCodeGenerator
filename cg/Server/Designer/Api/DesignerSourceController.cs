using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

// Read-only, active workspace and registered artifact identities only. No user-supplied absolute paths.
[ApiController]
[Route("api/workspaces/{workspaceId}/design-source/{pageId:int}")]
[ServiceFilter(typeof(WorkspaceAccessFilter))]
public sealed class DesignerSourceController(WorkspaceService workspaces, LocalWorkspaceSetupService setup,
    WorkspaceManifestStore manifests, WorkspaceSourceReader sources, DesignerReadRepository catalog) : ControllerBase
{
    private WorkspaceContext Active(string workspaceId, int? expectedRevision = null)
    {
        var workspace = workspaces.Get(workspaceId, expectedRevision);
        var active = setup.Status().ActiveWorkspace;
        if (workspace.Mode != "Existing" || active is null || active.WorkspaceId != workspaceId || active.Revision != workspace.Revision)
            throw new WorkspaceException("STALE_WORKSPACE", "Select the active initialized project to view source.", 409);
        return workspace;
    }

    private async Task<DesignerSourceFile[]> Files(WorkspaceContext workspace, int pageId, CancellationToken ct)
    {
        var entries = await catalog.ListDesignsAsync(ct);
        var page = entries.SingleOrDefault(p => p.PageID == pageId)
            ?? throw new WorkspaceException("DESIGN_NOT_FOUND", "Saved design no longer exists.", 404);
        var manifest = manifests.Read(workspace);
        return DesignerSourceProjection.Resolve(page, entries, manifest);
    }

    [HttpGet]
    public async Task<IActionResult> List(string workspaceId, int pageId, CancellationToken ct) =>
        new JsonResult(await Files(Active(workspaceId), pageId, ct), new System.Text.Json.JsonSerializerOptions { PropertyNamingPolicy = null });

    [HttpGet("file")]
    public async Task<IActionResult> ReadFile(string workspaceId, int pageId, [FromQuery] string relativePath, CancellationToken ct)
    {
        var workspace = Active(workspaceId);
        var file = (await Files(workspace, pageId, ct)).SingleOrDefault(f => f.RelativePath == relativePath)
            ?? throw new WorkspaceException("DESIGN_SOURCE_DENIED", "This file is not associated with the saved design.", 403);
        var source = sources.Read(Active(workspaceId, workspace.Revision), file.RelativePath);
        return new JsonResult(new DesignerSourceContent(file.RelativePath, source.Text, source.Exists, file.Ownership),
            new System.Text.Json.JsonSerializerOptions { PropertyNamingPolicy = null });
    }
}

internal static class DesignerSourceProjection
{
    internal static DesignerSourceFile[] Resolve(DesignerCatalogEntry page, DesignerCatalogEntry[] entries, WorkspaceManifest manifest)
    {
        var files = new Dictionary<string, DesignerSourceFile>(StringComparer.Ordinal);
        var byPath = manifest.Artifacts.Values.ToLookup(a => a.RelativePath, StringComparer.Ordinal);
        var owned = manifest.Artifacts.Values.Where(a => a.Ownership == "Generated" &&
            (a.ArtifactId.StartsWith($"fresh.page.{page.PageID}.", StringComparison.Ordinal) || a.ArtifactId.StartsWith($"fresh.design.{page.PageID}.", StringComparison.Ordinal)));
        void Add(string path)
        {
            if (!FreshWorkspacePolicy.AllowsSource(path) || FreshWorkspacePolicy.IsShared(path) || FreshWorkspacePolicy.IsSql(path)) return;
            var artifact = byPath[path].FirstOrDefault();
            if (artifact?.Ownership == "Generated" &&
                !artifact.ArtifactId.StartsWith($"fresh.page.{page.PageID}.", StringComparison.Ordinal) &&
                !artifact.ArtifactId.StartsWith($"fresh.design.{page.PageID}.", StringComparison.Ordinal)) return;
            files[path] = new(path, Path.GetFileName(path), artifact?.Ownership ?? "Expected");
        }
        foreach (var artifact in owned) Add(artifact.RelativePath);
        // Copied source is discoverable by module, not falsely attributed to a saved section.
        if (page.LayoutType == "Page" && System.Text.RegularExpressions.Regex.IsMatch(page.PageKey, @"\A[A-Za-z][A-Za-z0-9]*\z"))
        {
            var clientPrefix = $"client/src/modules/{page.PageKey}/";
            var serverPrefix = $"server/ptsOffice.Api/Modules/{char.ToUpperInvariant(page.PageKey[0])}{page.PageKey[1..]}/";
            foreach (var artifact in manifest.Artifacts.Values.Where(a => a.Ownership == "BaseCopy" &&
                (a.RelativePath.StartsWith(clientPrefix, StringComparison.Ordinal) || a.RelativePath.StartsWith(serverPrefix, StringComparison.Ordinal))))
                Add(artifact.RelativePath);
        }
        // Metadata-derived expected paths also cover the copied AR03 source before a first generation.
        foreach (var component in entries.Where(p => p.LayoutType == "Component" && p.DesignPurpose == "Custom" &&
            (p.PageID == page.PageID || p.AddEditDesignPageID == page.PageID)))
        {
            var owner = entries.SingleOrDefault(p => p.PageID == component.OwningModulePageID && p.LayoutType == "Page" && p.IsActive && p.PrimaryTableID == component.PrimaryTableID);
            if (owner is null || !System.Text.RegularExpressions.Regex.IsMatch(owner.PageKey, @"\A[A-Za-z][A-Za-z0-9]*\z") ||
                string.IsNullOrWhiteSpace(component.ComponentName) || !System.Text.RegularExpressions.Regex.IsMatch(component.ComponentName, @"\A[A-Z][A-Za-z0-9]{0,127}\z")) continue;
            var prefix = $"client/src/modules/{owner.PageKey}/";
            if (component.PageID == page.PageID) Add(prefix + "sections/" + component.ComponentName + ".tsx");
            if (component.AddEditDesignPageID == page.PageID && page.LayoutType == "Popup" && page.DesignPurpose == "AddEdit" && page.PrimaryTableID == component.PrimaryTableID)
            {
                string name;
                try { name = CodeGenerator.Api.CodeGeneration.Metadata.SectionGridMetadata.FormName(page.PageKey); }
                catch (InvalidOperationException) { continue; }
                Add(prefix + "form/" + name + ".tsx");
                Add(prefix + "config/" + name + ".schema.ts");
            }
        }
        return files.Values.OrderBy(f => f.RelativePath, StringComparer.Ordinal).ToArray();
    }
}
