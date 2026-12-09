using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

public sealed record ModelPreviewChange(string TemplateId, string RelativePath, string Status,
    string? OriginalContent, string GeneratedContent, string? OriginalHash, string GeneratedHash, string? ChangeId = null, string? MergedContent = null, string? BaselineContent = null, string? Ownership = null, int? OwnerDesignPageId = null, int[]? ContributorPageIds = null);

public sealed record WorkspaceModelPreviewResult(string WorkspaceId, int WorkspaceRevision, string TargetRoot,
    int? PageId, string MetadataRevision, ModelPreviewChange[] Files, string[] ReviewNotes, bool CanApply = false, RegistrationDecision[]? Registrations = null, string? HostFingerprint = null, CodeGenerator.Api.Output.Models.WorkspaceChangeSet? Approval = null,
    string Scope = "Page", CodeGenerator.Api.CodeGeneration.Metadata.ProjectDesignScopeEntry[]? Designs = null,
    CodeGenerator.Api.CodeGeneration.Metadata.ProjectDependencyEdge[]? Dependencies = null,
    ProjectPreviewIssue[]? ProjectIssues = null, string? Mode = null, string? EmissionProfile = null, string? EmissionProfileHash = null,
    CodeGenerator.Api.CodeGeneration.Metadata.GenerationOnlyPlan? OutputPlan = null, string? TargetIntegrationStatus = null, bool CanExport = false, bool CanPublish = false, IReadOnlyDictionary<string,double>? Timings = null, int RenderCacheHits = 0, int RenderedDesigns = 0);

public sealed record ProjectPreviewIssue(string Code, string Message, int? PageId = null);

// Read only. No ownership adoption, retirement, merge, or write authority is granted by a preview.
public static class WorkspaceModelPreview
{
    public static ModelPreviewChange[] Compare(WorkspaceContext workspace, WorkspaceSourceReader sources,
        IReadOnlyList<GeneratedFile> generated, CancellationToken ct = default, bool advisory = false, bool exactGeneratedBytes = false)
    {
        if (exactGeneratedBytes && !WorkspaceModes.IsOutput(workspace)) throw new WorkspaceException("OUTPUT_MODE", "Exact output comparison is reserved for Generation Only.");
        var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var changes = new List<ModelPreviewChange>();
        foreach (var file in generated.OrderBy(f => f.RelativePath, StringComparer.Ordinal))
        {
            ct.ThrowIfCancellationRequested();
            if (!paths.Add(file.RelativePath)) throw new WorkspaceException("DUPLICATE_PREVIEW_PATH", "Duplicate generated path.");
            var original = advisory ? sources.ReadForPreview(workspace, file.RelativePath) : sources.Read(workspace, file.RelativePath);
            if (original.Exists && original.Text is null) throw new WorkspaceException("PREVIEW_TEXT_ONLY", "Model preview supports source text only.");
            // Preserve the target's newline/BOM convention for equality, not an actual write.
            var comparable = exactGeneratedBytes ? System.Text.Encoding.UTF8.GetBytes(file.Content) : WorkspaceSourceReader.Encode(file.Content, original);
            var generatedHash = WorkspaceSourceReader.Hash(comparable);
            var status = !original.Exists ? "New" : original.Hash == generatedHash ? "Unchanged" : "Modified";
            changes.Add(new(file.TemplateId, file.RelativePath, status, original.Text, file.Content, original.Hash, generatedHash, OwnerDesignPageId: file.OwnerDesignPageId));
        }
        return changes.ToArray();
    }
}
