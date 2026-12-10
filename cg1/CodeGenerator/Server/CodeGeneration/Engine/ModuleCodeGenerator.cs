using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.CodeGeneration.TokenBuilders;
using CodeGenerator.Api.Designer.Metadata;

namespace CodeGenerator.Api.CodeGeneration.Engine;

// Pure canonical V1 rendering, scoped to Standard CRUD module source. No host edits.
public sealed class ModuleCodeGenerator(string serverRoot)
{
    internal static GenerationMetadata WithRepositoryNotes(GenerationMetadata model) => model.IndependentOnly ? model : model with { ReviewNotes = model.ReviewNotes.Concat(RepositoryServiceTokenBuilder.WriteBlockers(model).Select(note => "AR02 B05: " + note)).Distinct().ToArray() };

    internal static void EnsureStandardOnly(GenerationMetadata model)
    {
        if (model.IndependentOnly || model.IndependentFormOnly || model.RelatedSections is { Length: > 0 } || model.SectionPlans is { Length: > 0 })
            throw new InvalidOperationException("Phase 03 supports ordinary Standard CRUD only. Related Component / Popup generation is deferred; no files written.");
    }

    // Module-level backend rendering is deliberately staging-only until the Page, ownership,
    // registration and publication layers can consume a complete typed generation plan.
    internal Task<IReadOnlyList<GeneratedFile>> RenderSharedBackendAsync(AppGenerationSnapshot snapshot,
        int moduleId, CancellationToken ct = default)
    {
        var model = GenerationMetadataBuilder.BuildSharedBackend(snapshot, moduleId);
        var tokens = CreateIdentityTokens(model);
        var partials = new PartialTemplateRenderer(serverRoot, ct);
        BackendTokenBuilder.Build(model, tokens, partials);
        BackendInputTokenBuilder.Build(model, tokens, partials);
        RepositoryServiceTokenBuilder.Build(model, tokens, partials);
        return RenderTemplatesAsync(TemplateCatalog.SharedCrud.Where(t => t.Id.StartsWith("B", StringComparison.Ordinal)).ToArray(), tokens, ct);
    }

    // Staged shared data rendering; R02 navigation composition is intentionally separate.
    // The production publication gate remains closed until all consumers are integrated.
    internal Task<IReadOnlyList<GeneratedFile>> RenderSharedFrontendAsync(AppGenerationSnapshot snapshot,
        int moduleId, CancellationToken ct = default)
    {
        var model = GenerationMetadataBuilder.BuildSharedBackend(snapshot, moduleId);
        var plan = ReadModulePlan(snapshot, moduleId, model.Revision);
        var tokens = CreateIdentityTokens(model);
        var partials = new PartialTemplateRenderer(serverRoot, ct);
        ReactTokenBuilder.BuildSharedData(model, plan.Pages.Select(p => p.GridID).ToArray(), tokens, partials);
        return RenderTemplatesAsync(TemplateCatalog.SharedCrud.Where(t => t.Id.StartsWith("R", StringComparison.Ordinal) && t.Id != "R02").ToArray(), tokens, ct);
    }

    internal static ModuleGenerationPlan ReadModulePlan(AppGenerationSnapshot snapshot, int moduleId, string revision)
    {
        var identity = (snapshot.CrudModules ?? []).Single(m => m.CrudModuleID == moduleId);
        var members = snapshot.CommittedModuleMembers ?? throw new InvalidOperationException("MPM: complete committed membership is required.");
        var presentations = members.Where(m => m.Layout.Document.AppPages.Single().CrudModuleID == moduleId)
            .Select(m =>
            {
                var contract = ModuleContract.Build(identity, m.Table, m.Layout.Columns);
                if (contract.Fingerprint != revision || m.PageId != m.Layout.Document.AppPages.Single().PageID)
                    throw new InvalidOperationException("MPM: inconsistent shared module member snapshot.");
                return (Module: contract, Page: PagePresentation.Build(m.Layout, contract));
            }).ToArray();
        var root = snapshot.Layout.Document.AppPages.Single();
        if (root.CrudModuleID == moduleId && !presentations.Any(p => p.Page.PageID == root.PageID))
            throw new InvalidOperationException("MPM: selected Page is missing from committed membership.");
        return ModuleGenerationPlan.Build(presentations);
    }

    // Rendering only. Publication must consume typed ownership and the complete dependency closure.
    internal async Task<(ModuleGenerationPlan Plan, IReadOnlyList<GeneratedFile> Files, string[] Notes)> RenderOrdinaryModuleAsync(
        AppGenerationSnapshot snapshot, int moduleId, CancellationToken ct = default, bool includeRelated = false)
    {
        var shared = GenerationMetadataBuilder.BuildSharedBackend(snapshot, moduleId);
        EnsureStandardOnly(shared);
        var plan = ReadModulePlan(snapshot, moduleId, shared.Revision);
        var files = new List<GeneratedFile>();
        files.AddRange(await RenderSharedBackendAsync(snapshot, moduleId, ct));
        files.AddRange(await RenderSharedFrontendAsync(snapshot, moduleId, ct));
        var exports = new List<string>();
        var pages = new List<GenerationMetadata>();
        foreach (var page in plan.Pages)
        {
            var member = snapshot.CommittedModuleMembers!.Single(m => m.PageId == page.PageID);
            var model = GenerationMetadataBuilder.BuildModulePage(MemberSnapshot(snapshot, member), page.PageID, moduleId);
            if (!includeRelated) EnsureStandardOnly(model);
            pages.Add(model);
            var tokens = CreateIdentityTokens(model);
            var partials = new PartialTemplateRenderer(serverRoot, ct);
            ReactTokenBuilder.Build(model, tokens, partials);
            DetailFormTokenBuilder.Build(model, tokens, partials);
            DetailHookTokenBuilder.Build(model, tokens, partials);
            var rendered = await RenderTemplatesAsync(TemplateCatalog.ModulePagePresentation, tokens, ct);
            var navigation = (await RenderTemplatesAsync(TemplateCatalog.SharedCrud.Where(t => t.Id == "R02").ToArray(), tokens, ct)).Single();
            foreach (var file in rendered)
                files.Add(file with { OwnerDesignPageId = page.PageID,
                    Content = file.TemplateId == "R13" ? file.Content.TrimEnd() + "\n\n" + navigation.Content : file.Content });
            exports.Add($"export {{ {model.EntityKey}Module }} from './data/{model.EntityKey}.route';");
        }
        var registration = plan.Artifacts.Single(a => a.TemplateID == "R02");
        files.Add(new GeneratedFile("R02", registration.RelativePath, string.Join("\n", exports) + "\n"));
        if (files.Count != plan.Artifacts.Length || files.Select(f => f.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != files.Count ||
            files.Any(f => !plan.Artifacts.Any(a => a.RelativePath == f.RelativePath && a.TemplateID == f.TemplateId &&
                f.OwnerDesignPageId == (a.OwnerKind == "Page" ? (int?)a.OwnerID : null))))
            throw new InvalidOperationException("MPM: rendered artifacts do not match the complete module plan.");
        // Bind the exact planned identity, not the selected root, to each standard artifact.
        var planned = plan.Artifacts.ToDictionary(a => a.RelativePath, StringComparer.Ordinal);
        for (var i = 0; i < files.Count; i++)
        {
            var artifact = planned[files[i].RelativePath];
            var ownership = RegisteredArtifactOwnership.Create(artifact.OwnerKind, artifact.OwnerID, artifact.ContributorPageIDs);
            if (ownership.ArtifactId(files[i].TemplateId) != artifact.ArtifactID)
                throw new InvalidOperationException("MPM: rendered and planned ownership identities disagree.");
            files[i] = files[i] with { RegisteredOwnership = ownership };
        }
        if (includeRelated)
        {
            foreach (var pageModel in pages)
                files.AddRange(await RenderSectionsAsync(pageModel, ct));
        }
        var registered = RegisteredArtifactSet.Merge(files);
        ValidateOutputContract(registered);
        return (plan, registered, WithRepositoryNotes(shared).ReviewNotes.Concat(pages.SelectMany(p => p.ReviewNotes)).Distinct().ToArray());
    }

    private static AppGenerationSnapshot MemberSnapshot(AppGenerationSnapshot snapshot, LinkedDesignSnapshot member)
    {
        var root = new LinkedDesignSnapshot(snapshot.Layout.Document.AppPages.Single().PageID, snapshot.Layout, snapshot.Table);
        var linked = (snapshot.LinkedDesigns ?? []).Append(root).Concat(snapshot.CommittedModuleMembers ?? [])
            .Where(d => d.PageId != member.PageId).GroupBy(d => d.PageId).Select(group =>
            {
                var first = group.First();
                if (group.Any(d => ModuleContract.Hash(d) != ModuleContract.Hash(first)))
                    throw new InvalidOperationException("MPM: inconsistent committed design capture.");
                return first;
            }).OrderBy(d => d.PageId).ToArray();
        return snapshot with { Layout = member.Layout, Table = member.Table, LinkedDesigns = linked };
    }

    private static Dictionary<string,string> CreateIdentityTokens(GenerationMetadata model) => new(StringComparer.Ordinal)
    {
        ["entity_name"] = model.EntityName, ["module_key"] = model.ModuleKey,
        ["server_module_namespace"] = model.ServerModuleNamespace,
        ["entity_key"] = char.ToLowerInvariant(model.EntityName[0]) + model.EntityName[1..],
        ["entity_constant"] = model.EntityName.ToUpperInvariant()
    };

    private async Task<IReadOnlyList<GeneratedFile>> RenderTemplatesAsync(IReadOnlyList<TemplateDefinition> definitions,
        IReadOnlyDictionary<string,string> tokens, CancellationToken ct)
    {
        var files = new List<GeneratedFile>();
        foreach (var definition in definitions)
        {
            ct.ThrowIfCancellationRequested();
            var templatePath = Path.Combine(serverRoot, "Templates", "StandardCrud", definition.TemplatePath);
            var templateInfo = new FileInfo(templatePath);
            if (!templateInfo.Exists || templateInfo.Length > 256_000) throw new InvalidOperationException("Missing/oversized template: " + definition.TemplatePath);
            var text = await File.ReadAllTextAsync(templatePath, ct);
            var content = ScribanRenderer.Render(text, definition.TemplatePath, tokens, ct).TrimEnd() + "\n";
            var path = ScribanRenderer.Render(definition.OutputPath, definition.Id + " path", tokens, ct);
            files.Add(new GeneratedFile(definition.Id, path, content, null));
        }
        return files;
    }

    public async Task<IReadOnlyList<GeneratedFile>> RenderAsync(GenerationMetadata model, CancellationToken ct = default)
    {
        EnsureStandardOnly(model);
        return await RenderProjectDesignAsync(model, ct);
    }

    internal async Task<IReadOnlyList<GeneratedFile>> RenderProjectDesignAsync(GenerationMetadata model, CancellationToken ct = default)
    {
        if (!model.IndependentOnly && (model.SharedWritePolicy is not null || model.PageModule is not null))
            throw new InvalidOperationException("MPM: a shared backend model cannot be rendered as a Page.");
        var tokens = CreateIdentityTokens(model);
        var partials = new PartialTemplateRenderer(serverRoot, ct);
        var files = new List<GeneratedFile>();
        if (!model.IndependentOnly)
        {
        BackendTokenBuilder.Build(model, tokens, partials);
        BackendInputTokenBuilder.Build(model, tokens, partials);
        RepositoryServiceTokenBuilder.Build(model, tokens, partials);
        ReactTokenBuilder.Build(model, tokens, partials);
        DetailFormTokenBuilder.Build(model, tokens, partials);
        DetailHookTokenBuilder.Build(model, tokens, partials);
        files.AddRange(await RenderTemplatesAsync(TemplateCatalog.StandardCrud, tokens, ct));
        }
        files.AddRange(await RenderSectionsAsync(model, ct));
        ValidateOutputContract(files);
        return files;
    }

    private async Task<IReadOnlyList<GeneratedFile>> RenderSectionsAsync(GenerationMetadata model, CancellationToken ct)
    {
        var files = new List<GeneratedFile>();
        foreach (var plan in model.SectionPlans ?? [])
        {
            var declared = plan.Definition.Dependencies is { Length: > 0 };
            if (!model.IndependentFormOnly)
            {
                var templates = declared ? TemplateCatalog.SectionList.Select(t => t with { TemplatePath = "React/DeclaredSectionList.sbn" }).ToArray() : TemplateCatalog.SectionList;
                await Add(templates, SectionGridTokenBuilder.Component(plan, new PartialTemplateRenderer(serverRoot, ct)), plan.Definition.DesignPageId);
            }
            if (plan.FormModel is { } form && (!model.IndependentFormOnly || form.PageId == model.PageId))
            {
                var templates = declared ? TemplateCatalog.SectionCrud.Where(t => t.Id == "SG03").Select(t => t with { TemplatePath = "React/DeclaredSectionCrudForm.sbn" }).ToArray() : TemplateCatalog.SectionCrud;
                await Add(templates, SectionGridTokenBuilder.Form(plan, new PartialTemplateRenderer(serverRoot, ct)), form.PageId);
            }
        }
        return files;
        async Task Add(IReadOnlyList<TemplateDefinition> definitions, Dictionary<string,string> tokens, int owner)
        {
            foreach (var f in await RenderTemplatesAsync(definitions, tokens, ct))
                files.Add(f with { OwnerDesignPageId = owner, RegisteredOwnership = RegisteredArtifactOwnership.Create("Component", owner, [model.PageId]) });
        }
    }

    private static void ValidateOutputContract(IEnumerable<GeneratedFile> files)
    {
        if (files.Any(f => f.Content.Contains("/app/metadata/applicationMetadata", StringComparison.Ordinal) ||
                           f.Content.Contains("getSectionMetadata(", StringComparison.Ordinal)))
            throw new InvalidOperationException("CG_REBUILD_AR03: retired runtime metadata is not supported in fresh generation.");
        // Architectural guard: the active canonical module renderer never produces
        // per-design CSS or inline layout styling. Existing authored CSS imports remain valid.
        if (files.Any(f => f.RelativePath.EndsWith(".css", StringComparison.OrdinalIgnoreCase) ||
            f.RelativePath.EndsWith(".tsx", StringComparison.OrdinalIgnoreCase) &&
            (f.Content.Contains("<style", StringComparison.OrdinalIgnoreCase) ||
             f.Content.Contains("style={", StringComparison.Ordinal) ||
             f.Content.Contains(".generated.css", StringComparison.OrdinalIgnoreCase))))
            throw new InvalidOperationException("CG_REBUILD_FORM_LAYOUT: Generated style output violates the framework layout contract.");
    }

}
