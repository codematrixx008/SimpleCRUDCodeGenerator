using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.CodeGeneration.TokenBuilders;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Engine;

// Phase 04 R09: staging-only generation, shared by CLI and read-only workspace preview.
public sealed class ModuleCodeGenerator(string serverRoot)
{
    internal string ServerRoot => serverRoot;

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

    internal static (GeneratedFile[] Files, RegistrationDecision[] Decisions) ComposeMetadataSql(AppGenerationSnapshot snapshot, GenerationMetadata model, CancellationToken ct)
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

    internal static GenerationMetadata WithRepositoryNotes(GenerationMetadata model) => model.IndependentOnly ? model : model with { ReviewNotes = model.ReviewNotes.Concat(RepositoryServiceTokenBuilder.WriteBlockers(model).Select(note => "AR02 B05: " + note)).ToArray() };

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
            files.Add(new GeneratedFile(definition.Id, path, content, null));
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
        // Architectural guard: the active canonical module renderer never produces
        // per-design CSS or inline layout styling. Existing authored CSS imports remain valid.
        if (files.Any(f => f.RelativePath.EndsWith(".css", StringComparison.OrdinalIgnoreCase) ||
            f.RelativePath.EndsWith(".tsx", StringComparison.OrdinalIgnoreCase) &&
            (f.Content.Contains("<style", StringComparison.OrdinalIgnoreCase) ||
             f.Content.Contains("style={", StringComparison.Ordinal) ||
             f.Content.Contains(".generated.css", StringComparison.OrdinalIgnoreCase))))
            throw new InvalidOperationException("CG_REBUILD_FORM_LAYOUT: Generated style output violates the framework layout contract.");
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
