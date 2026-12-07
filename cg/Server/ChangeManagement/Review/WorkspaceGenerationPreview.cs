using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.CodeGeneration.TokenBuilders;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;
using System.Text.Json;
using System.Text;

using CodeGenerator.Api.CodeGeneration.Engine;
using static CodeGenerator.Api.CodeGeneration.Engine.ModuleCodeGenerator;

namespace CodeGenerator.Api.CodeGeneration.Output;

// Target-aware orchestration; the canonical generator owns artifact rendering.
public sealed class WorkspaceGenerationPreview(ModuleCodeGenerator generator)
{
    private string serverRoot => generator.ServerRoot;

    // Workspace-aware preview: render individual files once, compose against the selected host,
    // compare, validate the read set and committed metadata, then stage one combined output.
    public async Task<WorkspaceModelPreviewResult> GenerateWorkspacePreviewAsync(GenerationMetadataReader repository,
        int pageId, WorkspaceContext workspace, WorkspaceSourceReader sources, CancellationToken ct = default, bool stage = true, bool advisoryComparison = false)
    {
        var snapshot = await repository.ReadAsync(pageId, ct);
        var model = WithRepositoryNotes(GenerationMetadataBuilder.Build(snapshot, pageId));
        var individual = await RenderWorkspaceFilesAsync(model,workspace,sources,ct);
        var shared = ComposeRegistrations(model,workspace,sources,individual,ct);
        var sql = ComposeMetadataSql(snapshot, model, ct);
        var decisions = shared.Decisions.Concat(sql.Decisions).ToArray();
        var files = individual.Concat(shared.Files).Concat(sql.Files).ToArray();
        var changes = WorkspaceModelPreview.Compare(workspace, sources, files, ct, advisory: advisoryComparison);
        var hashes = new SortedDictionary<string, string?>(StringComparer.Ordinal);
        foreach (var pair in shared.HostHashes) hashes.Add(pair.Key, pair.Value);
        BaseProjectProvider.Entry[]? reviewedInventory = null;
        byte[] ReadReviewed(string path)
        {
            reviewedInventory ??= BaseProjectProvider.ReadInventory(serverRoot);
            var entry = reviewedInventory.SingleOrDefault(e => e.RelativePath == path)
                ?? throw new WorkspaceException("BASE_PROJECT_CHANGED", "Missing reviewed dependency: " + path);
            return BaseProjectProvider.ReadVerifiedFile(BaseProjectProvider.SourceRoot(serverRoot), entry);
        }
        // Static framework files are never generated/overwritten by Fresh Apply. Require the
        // reviewed owner-preview contract only when emitted code actually imports it.
        if (individual.Any(f => f.Content.Contains("<UnavailableOwnerSectionGrid", StringComparison.Ordinal)))
        {
            const string path = "client/src/framework/gridById/UnavailableOwnerSectionGrid.tsx";
            var dependency = sources.Read(workspace, path);
            var reviewed = ReadReviewed(path);
            if (dependency.Bytes is null || !BaseProjectProvider.SameTextContent(dependency.Bytes, reviewed))
                throw new WorkspaceException("FRESH_FRAMEWORK_REVISION", "Synchronize the authoritative Real Project owner-preview helper before generating related sections: " + path, 409);
            // Never modify a Real Project static helper to accommodate generated props.
            // Match only unavailable-owner JSX, not the saved-owner component's properties.
            var unavailableCalls = individual.SelectMany(f => System.Text.RegularExpressions.Regex.Matches(f.Content,
                @"<UnavailableOwnerSectionGrid\b[\s\S]*?/>").Cast<System.Text.RegularExpressions.Match>()).Select(m => m.Value).ToArray();
            var helper = Encoding.UTF8.GetString(reviewed);
            if ((unavailableCalls.Any(c => c.Contains(" collapsible=", StringComparison.Ordinal)) && !helper.Contains("collapsible?:", StringComparison.Ordinal)) ||
                (unavailableCalls.Any(c => c.Contains(" sectionMutationVisibility=", StringComparison.Ordinal)) && !helper.Contains("sectionMutationVisibility?:", StringComparison.Ordinal)))
                throw new WorkspaceException("FRESH_FRAMEWORK_REVISION", "The authoritative Real Project owner-preview helper does not support the requested collapse or action-visibility settings. Review the Real Project contract separately before generating this layout: " + path, 409);
            hashes[path] = dependency.Hash;
        }
        if (individual.Any(f => f.Content.Contains("<BsPageColumns", StringComparison.Ordinal)))
        {
            foreach (var path in new[] {
                "client/packages/my-bs-controls/src/page-framework/layout/BsPageColumns.tsx",
                "client/packages/my-bs-controls/src/page-framework/layout/BsPageColumns.css",
                "client/src/app/styles/app-form.css" })
            {
                var dependency = sources.Read(workspace, path);
                var reviewed = ReadReviewed(path);
                if (dependency.Bytes is null || !BaseProjectProvider.SameTextContent(dependency.Bytes, reviewed))
                    throw new WorkspaceException("FRESH_FRAMEWORK_REVISION", "Synchronize the reviewed AR03 layout dependency before generating forms: " + path, 409);
                hashes[path] = dependency.Hash;
            }
        }
        if (individual.Any(f => f.Content.Contains("useRetainedGridView", StringComparison.Ordinal)))
        {
            const string path = "client/src/framework/gridById/useRetainedGridView.ts";
            var dependency = sources.Read(workspace, path);
            if (!dependency.Exists)
                throw new WorkspaceException("FRESH_FRAMEWORK_REVISION", "Synchronize the GR03 static retained-grid helper before generating SectionGrid: " + path, 409);
            hashes[path] = dependency.Hash;
        }
        foreach (var change in changes)
        {
            if (hashes.TryGetValue(change.RelativePath, out var hash) && hash != change.OriginalHash)
                throw new WorkspaceException("STALE_HOST", "Host source changed during composition. Generate again.", 409);
            hashes[change.RelativePath] = change.OriginalHash;
        }
        void ValidateHost()
        {
            // Recompose only the registration read set (no rerender); detects added identity files as well as changed bytes.
            var current = ComposeRegistrations(model,workspace,sources,individual,ct);
            if (!shared.HostHashes.OrderBy(p => p.Key).SequenceEqual(current.HostHashes.OrderBy(p => p.Key)) ||
                !shared.Files.SequenceEqual(current.Files) ||
                JsonSerializer.Serialize(shared.Decisions) != JsonSerializer.Serialize(current.Decisions))
                throw new WorkspaceException("STALE_HOST", "Registration host changed during preview. Generate again.", 409);
            foreach (var pair in hashes)
            {
                ct.ThrowIfCancellationRequested();
                if (sources.Read(workspace, pair.Key).Hash != pair.Value)
                {
                    sources.InvalidatePreviewIndex();
                    throw new WorkspaceException("STALE_HOST", "Target changed during preview: " + pair.Key, 409);
                }
            }
        }
        var currentSnapshot = await repository.ReadAsync(pageId, ct);
        if (JsonSerializer.Serialize(snapshot) != JsonSerializer.Serialize(currentSnapshot))
            throw new WorkspaceException("STALE_METADATA", "Committed application metadata changed during preview. Generate again.", 409);
        ValidateHost();
        var fingerprint = WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new
        {
            workspace.WorkspaceId, workspace.Revision, Metadata = snapshot, Host = hashes,
            Files = changes.Select(c => new { c.RelativePath, c.GeneratedHash, c.OwnerDesignPageId })
        })));
        var notes = model.ReviewNotes.Concat(decisions.Where(d => d.Status is "Blocked" or "Conflict" or "Review")
            .Select(d => $"{d.Status}: {d.RelativePath}: {d.Message}")).ToArray();
        if (stage) await StagingFileWriter.WriteAsync(serverRoot, model with { ReviewNotes = notes }, files, ct,
            new { workspace.WorkspaceId, workspace.Revision, Fingerprint = fingerprint, HostHashes = hashes, Decisions = decisions });
        ValidateHost();
        return new WorkspaceModelPreviewResult(workspace.WorkspaceId, workspace.Revision, workspace.RootPath,
            pageId, model.Revision, changes, notes, false, decisions, fingerprint);
    }

    private static bool IsOrdinary(GeneratedFile file) => System.Text.RegularExpressions.Regex.IsMatch(file.TemplateId,@"\A(?:R(?:0[1-9]|1[0-4])|B0[1-9])\z");

    private static Dictionary<string,string> PathTokens(GenerationMetadata model) => SectionGridTokenBuilder.Common(model);

    private static string[] OrdinaryPaths(GenerationMetadata owner,CancellationToken ct) => TemplateCatalog.StandardCrud
        .Select(t=>ScribanRenderer.Render(t.OutputPath,t.Id+" path",PathTokens(owner),ct)).ToArray();

    private async Task<IReadOnlyList<GeneratedFile>> RenderWorkspaceFilesAsync(GenerationMetadata model,WorkspaceContext workspace,WorkspaceSourceReader sources,CancellationToken ct)
    {
        var files=(await generator.RenderAsync(model,ct)).ToList();
        foreach(var owner in (model.SectionPlans ?? []).Where(p=>p.Definition.Dependencies is not {Length:>0}).Select(p=>p.OwnerModel).DistinctBy(m=>m.PageId).OrderBy(m=>m.PageId))
        {
            if(!model.IndependentOnly && owner.PageId==model.PageId)continue;
            var paths=OrdinaryPaths(owner,ct);
            // Only a genuinely absent compatible ordinary module is auto-generated. Partially authored
            // modules must not be silently completed or replaced with guessed CRUD behavior.
            if(paths.Any(path=>sources.Read(workspace,path).Exists))continue;
            // An authored folder with different filenames is not an absent ordinary module.
            if(Directory.Exists(WorkspacePathValidator.ResolveCandidate(workspace.RootPath,$"client/src/modules/{owner.ModuleKey}")) ||
                Directory.Exists(WorkspacePathValidator.ResolveCandidate(workspace.RootPath,$"server/ptsOffice.Api/Modules/{owner.ServerModuleNamespace}")))continue;
            if(owner.RelatedSections is { Length: > 0 } nested && nested.Any(p=>!(model.SectionPlans ?? []).Any(x=>x.Definition.DesignPageId==p.Definition.DesignPageId)))
                continue; // never render an owner with unresolved section imports
            var child=await generator.RenderAsync(owner with {SectionPlans=null,IndependentOnly=false,IndependentFormOnly=false},ct);
            files.AddRange(child.Select(f=>f with {OwnerDesignPageId=owner.PageId}));
        }
        return files;
    }

    private SharedRegistrationResult ComposeRegistrations(GenerationMetadata model, WorkspaceContext workspace, WorkspaceSourceReader sources, IReadOnlyList<GeneratedFile> individual, CancellationToken ct)
    {
        if(!model.IndependentOnly && (model.SectionPlans is null || model.SectionPlans.Length==0))
            return SharedRegistrationComposer.Compose(model,workspace,sources,individual,serverRoot,ct);
        var ordinary=individual.Where(IsOrdinary).ToArray();
        var decisions=new List<RegistrationDecision>();
        var hashes=new SortedDictionary<string,string?>(StringComparer.Ordinal);
        var combined=new Dictionary<string,GeneratedFile>(StringComparer.Ordinal);
        var owners=(model.SectionPlans ?? []).Where(p=>p.Definition.Dependencies is not {Length:>0}).Select(p=>p.OwnerModel).DistinctBy(m=>m.PageId).OrderBy(m=>m.PageId).ToArray();
        var models=owners.Where(o=>ordinary.Any(f=>f.OwnerDesignPageId==o.PageId)).ToList();
        if(!model.IndependentOnly)models.Insert(0,model);
        if(models.Select(m=>m.ModuleKey).Distinct(StringComparer.OrdinalIgnoreCase).Count()!=models.Count ||
            models.Select(m=>m.EntityName).Distinct(StringComparer.OrdinalIgnoreCase).Count()!=models.Count ||
            models.SelectMany(m=>new[]{m.ParentTabId,m.ListTabId,m.DetailTabId}).Distinct().Count()!=3*models.Count ||
            models.Select(m=>m.GridId).Distinct().Count()!=models.Count)
            throw new InvalidOperationException("Conflicting ordinary module identities in the linked generation plan.");
        foreach(var module in models)
        {
            var own=ordinary.Where(f=>(f.OwnerDesignPageId ?? model.PageId)==module.PageId).ToArray();
            var shared=SharedRegistrationComposer.Compose(module,workspace,sources,own,serverRoot,ct,combined);
            foreach(var pair in shared.HostHashes)
            {
                if(hashes.TryGetValue(pair.Key,out var old) && old!=pair.Value)throw new WorkspaceException("STALE_HOST","Host source changed during linked registration composition.",409);
                hashes[pair.Key]=pair.Value;
            }
            decisions.AddRange(shared.Decisions);
            foreach(var file in shared.Files)
            {
                if(combined.ContainsKey(file.RelativePath) && !FreshWorkspacePolicy.IsShared(file.RelativePath))throw new InvalidOperationException("Conflicting module registration output: "+file.RelativePath);
                combined[file.RelativePath]=file;
            }
            foreach(var note in module.ReviewNotes.Where(n=>n.StartsWith("D",StringComparison.Ordinal)))
                if(module.PageId!=model.PageId)decisions.Add(new($"client/src/modules/{module.ModuleKey}/module.ts","Blocked",note,[]));
            foreach(var blocker in RepositoryServiceTokenBuilder.WriteBlockers(module))decisions.Add(new($"client/src/modules/{module.ModuleKey}/module.ts","Blocked",blocker,[]));
        }
        // Existing ordinary CRUD source is a dependency, never overwrite it as a side effect of a section preview.
        foreach(var owner in owners)
        {
            var paths=OrdinaryPaths(owner,ct);
            foreach(var path in paths)
            {
                var source=sources.Read(workspace,path);hashes[path]=source.Hash;
                if(source.Exists || ordinary.Any(f=>f.RelativePath==path))continue;
                decisions.Add(new(path,"Blocked","Owning module is incomplete or requires nested dependency generation; generate its complete compatible ordinary CRUD first.",[]));
            }
            var root=$"client/src/modules/{owner.ModuleKey}/";
            foreach(var (path,symbol) in new[]{(root+$"model/{owner.EntityName}Model.ts",owner.EntityName+"FormValues"),(root+$"data/{owner.EntityKey}.service.ts",owner.EntityName+"Service"),(root+$"hooks/use{owner.EntityName}DetailPage.ts","project"+owner.EntityName+"Create"),(root+$"hooks/use{owner.EntityName}DetailPage.ts","project"+owner.EntityName+"Patch"),(root+$"data/{owner.EntityKey}.api.ts",owner.EntityName+"ApiProvider"),(root+$"data/{owner.EntityKey}.queries.ts","useAdd"+owner.EntityName+"Mutation"),(root+$"data/{owner.EntityKey}.queries.ts","useSave"+owner.EntityName+"Mutation"),(root+$"data/{owner.EntityKey}.queries.ts","useDelete"+owner.EntityName+"Mutation"),($"server/ptsOffice.Api/Modules/{owner.ServerModuleNamespace}/Controllers/{owner.ServerModuleNamespace}Controller.cs",owner.ServerModuleNamespace+"Controller")})
            {
                var generated=ordinary.SingleOrDefault(f=>f.RelativePath==path);
                if(generated is not null && generated.Content.Contains(symbol,StringComparison.Ordinal))continue;
                var existing=sources.Read(workspace,path);hashes[path]=existing.Hash;
                if(existing.Text is null || !existing.Text.Contains(symbol,StringComparison.Ordinal)) decisions.Add(new(path,"Blocked","Generate the compatible owning module with the existing Standard CRUD engine first; no guessed API or duplicate backend.",[]));
            }
        }
        foreach(var plan in (model.SectionPlans ?? []).Where(p=>p.Definition.Dependencies is {Length:>0}))
        {
            var prefix=$"client/src/modules/{plan.Definition.ModuleKey}/";
            foreach(var dep in plan.Definition.Dependencies!)
            {
                var path=prefix+dep.Path;
                var existing=sources.Read(workspace,path);hashes[path]=existing.Hash;
                if(!existing.Exists || dep.Export is string symbol && (existing.Text is null || !DeclaredExportExists(existing.Text,symbol)))
                    decisions.Add(new(path,"Blocked","Declared dependency or named export missing: "+dep.Role,[]));
            }
            decisions.Add(new(prefix+"sections/"+plan.Definition.ComponentName+".tsx","Blocked","Declared section preview only: native generation and runtime contract compatibility remain pending.",[]));
        }
        foreach(var plan in (model.SectionPlans ?? []).Where(p=>p.Definition.Dependencies is not {Length:>0} && p.Definition.ContextBindings is {Length:>0}))
            decisions.Add(new($"client/src/modules/{plan.Definition.ModuleKey}/sections/{plan.Definition.ComponentName}.tsx","Blocked","Declared numeric context preview only: verify existing runtime execution contract before Apply.",[]));
        return new(combined.Values.OrderBy(f=>f.RelativePath,StringComparer.Ordinal).ToArray(),decisions.ToArray(),hashes);
    }

    internal static bool DeclaredExportExists(string text,string symbol)
    {
        var escaped=System.Text.RegularExpressions.Regex.Escape(symbol);
        // Lexical declaration check only, not signature validation. Includes RTK destructured exports.
        return System.Text.RegularExpressions.Regex.IsMatch(text,@"\bexport\s+(?:declare\s+)?(?:async\s+)?(?:function|class|interface|type|const|let|var|enum)\s+"+escaped+@"\b") ||
            System.Text.RegularExpressions.Regex.Matches(text,@"\bexport\s+(?:(?:const|let|var|type)\s+)?\{([^}]+)\}").Cast<System.Text.RegularExpressions.Match>().Any(m=>m.Groups[1].Value.Split(',').Any(part=>System.Text.RegularExpressions.Regex.IsMatch(part.Trim(),@"^(?:type\s+)?"+escaped+@"(?:\s*:\s*[^,]+)?$|^\w+\s+as\s+"+escaped+"$")));
    }

}
