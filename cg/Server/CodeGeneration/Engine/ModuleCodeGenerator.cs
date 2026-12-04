using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.CodeGeneration.TokenBuilders;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;
using System.Text.Json;
using System.Text;

namespace CodeGenerator.Api.CodeGeneration.Engine;

// Phase 04 R09: staging-only generation, shared by CLI and read-only workspace preview.
public sealed class ModuleCodeGenerator(string serverRoot)
{
    public async Task<GenerationResult> GenerateAsync(GenerationMetadataReader repository, int pageId, CancellationToken ct = default)
    {
        var (result, _) = await GenerateWithFilesAsync(repository, pageId, ct);
        return result;
    }

    public async Task<GenerationResult> GeneratePreviewAsync(AppGenerationSnapshot snapshot, int pageId, CancellationToken ct = default)
    {
        var (result, _) = await GenerateSnapshotWithFilesAsync(snapshot, pageId, ct);
        return result;
    }

    public async Task<(GenerationResult Result, IReadOnlyList<GeneratedFile> Files)> GenerateWithFilesAsync(
        GenerationMetadataReader repository, int pageId, CancellationToken ct = default)
    {
        var snapshot = await repository.ReadAsync(pageId, ct);
        return await GenerateSnapshotWithFilesAsync(snapshot, pageId, ct);
    }

    private async Task<(GenerationResult Result, IReadOnlyList<GeneratedFile> Files)> GenerateSnapshotWithFilesAsync(
        AppGenerationSnapshot snapshot, int pageId, CancellationToken ct)
    {
        var model = WithRepositoryNotes(GenerationMetadataBuilder.Build(snapshot, pageId));
        var individual = await RenderAsync(model, ct);
        var sql = ComposeMetadataSql(snapshot, model, ct);
        var files = individual.Concat(sql.Files).ToArray();
        model = model with { ReviewNotes = model.ReviewNotes.Concat(sql.Decisions.Select(d => d.Message)).ToArray() };
        var result = await StagingFileWriter.WriteAsync(serverRoot, model, files, ct);
        return (result, files);
    }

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
                throw new WorkspaceException("FRESH_FRAMEWORK_REVISION", "Synchronize the reviewed AR03 BSYNC-V3 B01 static owner-preview helper before generating related sections: " + path, 409);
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
        var files=(await RenderAsync(model,ct)).ToList();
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
            var child=await RenderAsync(owner with {SectionPlans=null,IndependentOnly=false,IndependentFormOnly=false},ct);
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

    private static (GeneratedFile[] Files, RegistrationDecision[] Decisions) ComposeMetadataSql(AppGenerationSnapshot snapshot, GenerationMetadata model, CancellationToken ct)
    {
        var path = CommittedMetadataSql.PathFor(model);
        try
        {
            return ([CommittedMetadataSql.Build(snapshot, model, ct)], [new(path, "Review", "Metadata deployment SQL for a separate prepared database only. Already committed in the common database; never execute automatically. Divergent existing rows require explicit migration.", [])]);
        }
        catch (Exception ex) when (ex is InvalidOperationException or WorkspaceException)
        {
            return ([], [new(path, "Blocked", "Metadata SQL not generated: " + ex.Message, [])]);
        }
    }

    private static GenerationMetadata WithRepositoryNotes(GenerationMetadata model) => model.IndependentOnly ? model : model with { ReviewNotes = model.ReviewNotes.Concat(RepositoryServiceTokenBuilder.WriteBlockers(model).Select(note => "AR02 B05: " + note)).ToArray() };

    public async Task<IReadOnlyList<GeneratedFile>> RenderAsync(GenerationMetadata model, CancellationToken ct = default)
    {
        var tokens = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["entity_name"] = model.EntityName, ["module_key"] = model.ModuleKey,
            ["server_module_namespace"] = model.ServerModuleNamespace,
            ["entity_key"] = char.ToLowerInvariant(model.EntityName[0]) + model.EntityName[1..],
            ["entity_constant"] = model.EntityName.ToUpperInvariant()
        };
        var files = new List<GeneratedFile>();
        if (!model.IndependentOnly)
        {
        BackendTokenBuilder.Build(model, tokens);
        BackendInputTokenBuilder.Build(model, tokens);
        RepositoryServiceTokenBuilder.Build(model, tokens);
        ReactTokenBuilder.Build(model, tokens);
        DetailFormTokenBuilder.Build(model, tokens);
        DetailHookTokenBuilder.Build(model, tokens);
        foreach (var definition in TemplateCatalog.StandardCrud)
        {
            ct.ThrowIfCancellationRequested();
            var templatePath = Path.Combine(serverRoot, "Templates", "StandardCrud", definition.TemplatePath);
            var templateInfo = new FileInfo(templatePath);
            if (!templateInfo.Exists || templateInfo.Length > 256_000) throw new InvalidOperationException("Missing/oversized template: " + definition.TemplatePath);
            var text = await File.ReadAllTextAsync(templatePath, ct);
            var content = ScribanRenderer.Render(text, definition.TemplatePath, tokens, ct).TrimEnd() + "\n";
            var path = ScribanRenderer.Render(definition.OutputPath, definition.Id + " path", tokens, ct);
            files.Add(new(definition.Id, path, content));
        }
        }
        foreach(var plan in model.SectionPlans ?? [])
        {
            var declared = plan.Definition.Dependencies is {Length:>0};
            var sectionTemplates = declared ? TemplateCatalog.SectionList.Select(t=>t with {TemplatePath="React/DeclaredSectionList.sbn"}).ToArray() : TemplateCatalog.SectionList;
            var formTemplates = declared ? TemplateCatalog.SectionCrud.Where(t=>t.Id=="SG03").Select(t=>t with {TemplatePath="React/DeclaredSectionCrudForm.sbn"}).ToArray() : TemplateCatalog.SectionCrud;
            if (!model.IndependentFormOnly || plan.Definition.ComponentName.Length > 0 &&
                (plan.FormModel?.PageId != model.PageId || (model.SectionPlans ?? []).Any(p=>p.OwnerModel.RelatedSections?.Any(r=>r.Definition.DesignPageId==plan.Definition.DesignPageId)==true)))
                await RenderDesign(sectionTemplates,SectionGridTokenBuilder.Component(plan),plan.Definition.DesignPageId);
            if(plan.FormModel is {} form) await RenderDesign(formTemplates,SectionGridTokenBuilder.Form(plan),form.PageId);
        }
        if (files.Any(f => f.Content.Contains("/app/metadata/applicationMetadata", StringComparison.Ordinal) ||
                           f.Content.Contains("getSectionMetadata(", StringComparison.Ordinal)))
            throw new InvalidOperationException("CG_REBUILD_AR03: retired runtime metadata is not supported in fresh generation.");
        return files;
        async Task RenderDesign(IReadOnlyList<TemplateDefinition> definitions,Dictionary<string,string> designTokens,int owner)
        {
            foreach(var definition in definitions)
            {
                ct.ThrowIfCancellationRequested();
                var path=ScribanRenderer.Render(definition.OutputPath,definition.Id+" path",designTokens,ct);
                var template=await File.ReadAllTextAsync(Path.Combine(serverRoot,"Templates","StandardCrud",definition.TemplatePath),ct);
                var content=ScribanRenderer.Render(template,definition.TemplatePath,designTokens,ct).TrimEnd()+"\n";
                var file=new GeneratedFile(definition.Id,path,content,owner);
                var previous=files.SingleOrDefault(f=>string.Equals(f.RelativePath,path,StringComparison.OrdinalIgnoreCase));
                if(previous is not null && previous!=file)throw new InvalidOperationException("Conflicting independent design output: "+path);
                if(previous is null)files.Add(file);
            }
        }
    }
}
