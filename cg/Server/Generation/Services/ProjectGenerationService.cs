using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

public sealed class ProjectGenerationService(FormSchemaReadRepository repository, GenerationPlanner planner,
    ReactListTargetProvider registrations, FormSchemaResolver schemas, FormSchemaValidator schemaValidator,
    FormTsxResolver forms, TypeScriptModelResolver models, ReactListResolver lists, ReactDetailResolver details,
    GenerationService schemaService, FormTsxGenerationService formService, TypeScriptModelGenerationService modelService,
    ReactListGenerationService listService, ReactDetailGenerationService detailService, BaselineSourceReader baseline,
    ModuleArtifactService additional, SqlGenerationService sql, ProjectSkeletonProvider skeleton, TargetContractProvider schemaTargets, IHostEnvironment environment)
{
    public bool IsRegisteredPage(int pageId) => registrations.ContainsPage(pageId);
    public bool IsHistoricalSelection(ModuleGenerationSelection selection) => registrations.All.Any(target =>
        target.PageId == selection.PageId && target.ModuleKey.Equals(selection.ModuleId, StringComparison.OrdinalIgnoreCase));

    public async Task<ModuleContractPreview> PrepareStandardContractAsync(ModuleGenerationSelection selection, CancellationToken ct)
    {
        var contract = await ResolveStandardContractAsync(selection, ct);
        using var inputs = planner.CaptureInputs();
        var preview = planner.PreviewStandardContract(contract);
        planner.VerifyCapturedInputs();
        return preview;
    }

    internal async Task<(ProjectGenerationResult Result, ResolvedModuleContract Contract)> RenderStandardWorkspaceAsync(
        ProjectGenerationRequest request, CancellationToken ct, ModuleMetadataSnapshot? committedFixture = null)
    {
        if (request.ParsedScope != GenerationScope.SelectedArtifacts || request.Design is not null ||
            request.OutputMode != "GeneratedFilesOnly" || request.Modules is not { Length: 1 } ||
            request.ArtifactTypes is null || request.ArtifactTypes.Distinct().Count() != request.ArtifactTypes.Length ||
            !request.ArtifactTypes.Contains("ReactModule") || !request.ArtifactTypes.Contains("CSharpModule") ||
            request.ArtifactTypes.Any(t => t is not ("ReactModule" or "CSharpModule" or "SqlModule")))
            throw new GenerationException("STANDARD_WORKSPACE_SELECTION", "Choose one committed standard Page and both complete React/.NET layers.");
        var contract = committedFixture is null ? await ResolveStandardContractAsync(request.Modules[0], ct)
            : ResolveStandardContract(committedFixture, request.Modules[0]);
        var result = await RenderStandardAsync(request.Modules[0], true, request.ArtifactTypes.Contains("SqlModule"), ct, contract);
        return (result, contract);
    }

    private async Task<ResolvedModuleContract> ResolveStandardContractAsync(ModuleGenerationSelection selection, CancellationToken ct)
    {
        if (selection.PageId <= 0 || string.IsNullOrWhiteSpace(selection.ModuleId) || string.IsNullOrWhiteSpace(selection.ExpectedRevision))
            throw new GenerationException("INVALID_REQUEST", "Choose a committed Page and revision.");
        var snapshot = await repository.LoadModuleMetadataAsync(selection.PageId, ct);
        return ResolveStandardContract(snapshot, selection);
    }

    private ResolvedModuleContract ResolveStandardContract(ModuleMetadataSnapshot snapshot, ModuleGenerationSelection selection)
    {
        if (schemaTargets.ContainsTable(snapshot.Table.TableId) || registrations.All.Any(t =>
            t.ModuleKey.Equals(selection.ModuleId, StringComparison.OrdinalIgnoreCase)))
            throw new GenerationException("REVIEWED_MODULE_PROTECTED", "Use the existing reviewed module contract for this table or page.");
        var contract = ModuleContractResolver.Resolve(snapshot, selection, schemaTargets.ReviewedSources(), schemaTargets.ReviewedActions());
        // Protect authored/static module paths in the approved Base before returning prospective paths.
        var baseRoot = Path.Combine(environment.ContentRootPath, "Templates", "SmartOffice", "Skeleton", CodeGenerator.Api.Projects.Ac01Baseline.PackDirectory, "files");
        if (!Directory.Exists(Path.Combine(baseRoot, "client", "src", "modules")) ||
            !Directory.Exists(Path.Combine(baseRoot, "server", "ptsOffice.Api", "Modules")))
            throw new GenerationException("BASE_NOT_AVAILABLE", "The approved AC01 Base is required to validate historical module ownership. Restore its reviewed pack using docs/ARCHIVED_CAPABILITIES_INDEX.md.");
        if (new[] { Path.Combine(baseRoot, "client", "src", "modules", contract.Registration.ModuleKey),
            Path.Combine(baseRoot, "server", "ptsOffice.Api", "Modules", contract.Registration.ServerModuleNamespace) }.Any(path =>
            Directory.Exists(Path.GetDirectoryName(path)) && Directory.EnumerateDirectories(Path.GetDirectoryName(path)!)
                .Any(existing => string.Equals(Path.GetFileName(existing), Path.GetFileName(path), StringComparison.OrdinalIgnoreCase))))
            throw new GenerationException("STATIC_MODULE_PROTECTED", "The derived module path belongs to the approved Base.");
        return contract;
    }

    /// <summary>Review core artifacts through the existing planner and renderers. No deployable module or workspace writes.</summary>
    public Task<ProjectGenerationResult> PreviewStandardCoreAsync(ModuleGenerationSelection selection, CancellationToken ct) =>
        RenderStandardAsync(selection, false, false, ct);

    // Same production orchestration and artifact registries; the standard contract replaces only
    // the registered target input. No workspace writes or Base copy occur in this method.
    private async Task<ProjectGenerationResult> RenderStandardAsync(ModuleGenerationSelection selection,
        bool includeBackend, bool includeSql, CancellationToken ct, ResolvedModuleContract? resolved = null)
    {
        using var inputs = planner.CaptureInputs();
        var contract = resolved ?? await ResolveStandardContractAsync(selection, ct);
        // A prepared contract can expose pending capabilities for inspection. Full source generation
        // must not silently drop any unresolved physical or persistence dependency.
        if (includeBackend)
        {
            var blocking = contract.PendingCapabilities.Where(c => c.StartsWith("MODEL_DEFAULT:", StringComparison.Ordinal) ||
                c.StartsWith("MANDATORY_CREATE_FIELD_NOT_EDITABLE:", StringComparison.Ordinal) ||
                c.StartsWith("EXACT_NUMBER_CONTRACT:", StringComparison.Ordinal) || c.StartsWith("CHOICE_WRITE_POLICY_REVIEW:", StringComparison.Ordinal) || c.StartsWith("PHYSICAL_COLUMN_NOT_REGISTERED:", StringComparison.Ordinal) ||
                c is "UNREVIEWED_OPTION_CONTRACT" or "PRIMARY_KEY_INSERT_CONTRACT_REVIEW").ToArray();
            if (blocking.Length > 0) throw new GenerationException("STANDARD_MODULE_CONTRACT", string.Join("; ", blocking));
        }
        var snapshot = contract.Metadata.Layout;
        var request = new GenerationRequest(selection.PageId, contract.Registration.DetailTabId, selection.ExpectedRevision);
        var detailSchema = schemas.Resolve(snapshot, request, contract.FormSchema);
        schemaValidator.Validate(detailSchema);
        var form = forms.Resolve(snapshot, request, contract);
        var prepared = new PreparedArtifact[]
        {
            new(selection.ModuleId, "TypeScriptModel", models.Resolve(snapshot, request, contract)),
            new(selection.ModuleId, "FormSchema", detailSchema),
            new(selection.ModuleId, "FormTsx", form),
            new(selection.ModuleId, "ReactList", lists.Resolve(snapshot, request with { ChildTabId = contract.Registration.ListTabId }, contract.Registration)),
            new(selection.ModuleId, "ReactDetail", details.Resolve(snapshot, request, contract, form))
        };
        var plan = planner.Build(prepared, GenerationPlanner.Fingerprint(contract), standardContracts: [contract], standardCorePreview: true);
        var companionTypes = ReviewedArtifactCatalog.StandardReactTypes.ToHashSet(StringComparer.Ordinal);
        if (includeBackend) companionTypes.UnionWith(ReviewedArtifactCatalog.StandardBackendTypes);
        var preflight = additional.PlanAdditions(plan, [selection], companionTypes, standard: contract);
        SqlGenerationModel? sqlModel = null;
        if (includeSql)
        {
            sqlModel = StandardSqlPhysicalDefinitions.Resolve(contract);
            preflight = preflight with { Artifacts = preflight.Artifacts.Append(SqlGenerationService.PlanStandardTable(sqlModel)).Append(SqlGenerationService.PlanStandardMetadata(contract)).ToArray() };
        }
        var baseRoot = Path.Combine(environment.ContentRootPath, "Templates", "SmartOffice", "Skeleton", CodeGenerator.Api.Projects.Ac01Baseline.PackDirectory, "files");
        if (!Directory.Exists(baseRoot))
            throw new GenerationException("BASE_NOT_AVAILABLE", "Restore the reviewed AC01 pack using docs/ARCHIVED_CAPABILITIES_INDEX.md.");
        // Reuse the curated dependency validator with approved Base and planned module files.
        DependencyGraph.ValidateCuratedFiles(preflight, Directory.EnumerateFiles(baseRoot, "*", SearchOption.AllDirectories)
            .Select(path => Path.GetRelativePath(baseRoot, path).Replace('\\', '/'))
            .Concat(preflight.Artifacts.Where(a => a.Action == "Generate").Select(a => a.Artifact.RelativePath)));
        var output = prepared.Select(entry => RenderPrepared(snapshot, entry,
            plan.Artifacts.Single(a => a.Artifact.ArtifactId == GenerationPlanner.Id(entry.ModuleId, entry.ArtifactType)), ct)).ToArray();
        var result = additional.Render(new(plan, output), new Dictionary<int, FormSchemaSnapshot> { [selection.PageId] = snapshot },
            [selection], companionTypes, [contract.Operations], ct, standard: contract, standardForm: form);
        if (sqlModel is not null)
        {
            result = sql.RenderStandardTable(result, sqlModel, ct);
            result = sql.RenderStandardMetadata(result, contract, ct);
        }
        DependencyGraph.ValidateRenderedPlan(preflight, result.Plan, result.Artifacts.Select(a => a.RelativePath));
        planner.VerifyCapturedInputs();
        return result with { Plan = result.Plan with { Diagnostics = result.Plan.Diagnostics.Append(new GenerationDiagnostic(
            includeBackend ? "STANDARD_MODULE_SOURCE_REVIEW" : "STANDARD_CORE_REVIEW_ONLY", "warning",
            includeBackend ? "Generated module source only. Shared workspace registrations, native target acceptance and Apply remain separate gates. SQL is fresh review only."
                : "React source review only. Backend/SQL, shared registrations and native acceptance remain separate. No Apply or deployment.")).ToArray() } };
    }

    private RenderedArtifact RenderPrepared(FormSchemaSnapshot snapshot, PreparedArtifact entry, PlannedArtifact planned, CancellationToken ct) => entry.Model switch
    {
        FormSchemaGenerationModel schema => schemaService.Render(snapshot, schema, planned, ct),
        FormTsxGenerationModel form => formService.Render(snapshot, form, planned, ct),
        TypeScriptModelGenerationModel model => modelService.Render(snapshot, model, planned, ct),
        ReactListGenerationModel list => listService.Render(snapshot, list, planned, ct),
        ReactDetailGenerationModel detail => detailService.Render(snapshot, detail, planned, ct),
        _ => throw new GenerationException("ARTIFACT_TYPE", entry.ArtifactType)
    };

    /// <summary>Current metadata owns Page identity; old registry numbers cannot capture a new module.</summary>
    public async Task<RenderedArtifact> PreviewAc01SingleAsync(string type, GenerationRequest request, CancellationToken ct)
    {
        var snapshot = await repository.LoadModuleMetadataAsync(request.PageId, ct);
        var page = snapshot.Layout.Document.AppPages.Single(p => p.PageID == request.PageId);
        var selection = new ModuleGenerationSelection(page.PageKey, request.PageId, request.ExpectedRevision);
        var contract = ResolveStandardContract(snapshot, selection);
        var tab = type == "ReactList" ? contract.Registration.ListTabId : contract.Registration.DetailTabId;
        if (request.ChildTabId != tab) throw new GenerationException("INVALID_LAYOUT", "Select the saved standard tab.");
        var standard = await RenderStandardAsync(selection, false, false, ct, contract);
        var item = standard.Artifacts.SingleOrDefault(a => a.ArtifactType == type)
            ?? throw new GenerationException("ARTIFACT_TYPE", type);
        return item with { Diagnostics = item.Diagnostics.Concat(standard.Plan.Diagnostics).ToArray() };
    }

    public async Task<RenderedArtifact> PreviewSingleAsync(string type, GenerationRequest request, CancellationToken ct)
    {
        if (!registrations.ContainsPage(request.PageId)) return await PreviewAc01SingleAsync(type, request, ct);
        var registration = registrations.ResolvePage(request.PageId);
        var expectedTab = type == "ReactList" ? registration.ListTabId : registration.DetailTabId;
        if (request.ChildTabId != expectedTab) throw new GenerationException("INVALID_LAYOUT", "Select the registered tab.");
        var result = await ExecuteAsync(new([new(registration.ModuleKey, request.PageId, request.ExpectedRevision)], [type], IncludeRelocationDependencies: false), true, ct);
        var artifact = result.Artifacts.Single();
        var diagnostics = artifact.Diagnostics.Concat(result.Plan.Diagnostics).ToList();
        // Standalone, read-only preview of the reviewed Department schema/form/model/list pilot.
        // Keep the existing planner, revision validation and workspace Apply gate unchanged.
        if (registration.ModuleKey == "departments" && type is ("FormSchema" or "FormTsx" or "TypeScriptModel" or "ReactList" or "ReactDetail"))
        {
            var originalPath = result.Plan.Artifacts.Single(a => a.Action == "Generate" &&
                a.Artifact.RelativePath == artifact.RelativePath).Artifact.OriginalRelativePath;
            var original = baseline.ReadDec01DepartmentPreview(originalPath);
            artifact = artifact with { OriginalContent = original.Content, OriginalHash = original.Hash };
            diagnostics.Add(new("DEC01_DEPARTMENT_PREVIEW_ONLY", "warning",
                "Compared with the pinned Dec01 Department reference. Full HRMS module generation and Apply are not yet enabled."));
        }
        return artifact with { Diagnostics = diagnostics.ToArray() };
    }

    public async Task<RenderedArtifact> PreviewGridSchemaAsync(GenerationRequest request, CancellationToken ct) =>
        RenderGridSchemaPreview(await repository.LoadModuleMetadataAsync(request.PageId, ct), request);

    internal RenderedArtifact RenderGridSchemaPreview(ModuleMetadataSnapshot saved, GenerationRequest request)
    {
        var page = saved.Layout.Document.AppPages.Single(p => p.PageID == request.PageId);
        var selection = new ModuleGenerationSelection(page.PageKey, request.PageId, request.ExpectedRevision);
        if (!IsHistoricalSelection(selection))
        {
            var contract = ResolveStandardContract(saved, selection);
            if (request.ChildTabId != contract.Registration.ListTabId)
                throw new GenerationException("GRID_REVIEW_SCOPE", "Select the saved standard List tab.");
            var committed = contract.Metadata.Layout;
            return GridSchemaReview.Render(committed, lists.Resolve(committed, request, contract.Registration), contract);
        }
        var registration = registrations.ResolveModule(page.PageKey);
        if (registration.ModuleKey != "departments" || request.ChildTabId != registration.ListTabId)
            throw new GenerationException("GRID_REVIEW_SCOPE", "Select the saved Department List tab.");
        return GridSchemaReview.Render(saved.Layout, lists.Resolve(saved.Layout, request));
    }

    public async Task<IReadOnlyList<RenderedArtifact>> PreviewDec01DepartmentReactAsync(GenerationRequest request, CancellationToken ct)
    {
        var registration = registrations.ResolvePage(request.PageId);
        if (registration.ModuleKey != "departments" || request.ChildTabId != registration.DetailTabId)
            throw new GenerationException("DEC01_REACT_REVIEW_SCOPE", "Select the saved Department Detail tab.");
        // One committed snapshot, existing resolvers, planner and template engine. Not a workspace operation.
        var result = await ExecuteAsync(new([new(registration.ModuleKey, request.PageId, request.ExpectedRevision)],
            Dec01DepartmentReactReview.ArtifactTypes(), IncludeRelocationDependencies: false), true, ct, new PathOverrides(new(), new()),
            dec01ReactReview: true);
        return Dec01DepartmentReactReview.Compare(result.Artifacts, baseline);
    }

    public async Task<IReadOnlyList<RenderedArtifact>> PreviewDec01DepartmentBackendAsync(GenerationRequest request, CancellationToken ct)
    {
        var registration = registrations.ResolvePage(request.PageId);
        if (registration.ModuleKey != "departments" || request.ChildTabId != registration.DetailTabId)
            throw new GenerationException("DEC01_BACKEND_REVIEW_SCOPE", "Select the saved Department Detail tab.");
        var result = await ExecuteAsync(new([new(registration.ModuleKey, request.PageId, request.ExpectedRevision)],
            Dec01DepartmentBackendReview.ArtifactTypes(), IncludeRelocationDependencies: false), true, ct,
            new PathOverrides(new(), new()), dec01BackendReview: true);
        return Dec01DepartmentBackendReview.Compare(result.Artifacts, baseline);
    }

    public async Task<DepartmentIntegrationReviewResult> PreviewDec01DepartmentIntegrationAsync(GenerationRequest request, CancellationToken ct)
    {
        var react = await PreviewDec01DepartmentReactAsync(request, ct);
        var backend = await PreviewDec01DepartmentBackendAsync(request, ct);
        var baseProject = skeleton.PlanHrms("SmartOffice-HRMS-Review", ct);
        return Dec01DepartmentIntegrationReview.Build(baseProject, react, backend, baseline, request.ExpectedRevision);
    }

    public async Task<byte[]> DownloadDec01DepartmentIntegrationAsync(DepartmentIntegrationDownloadRequest request, CancellationToken ct)
    {
        var review = await PreviewDec01DepartmentIntegrationAsync(new(request.PageId, request.ChildTabId, request.ExpectedRevision), ct);
        return Dec01DepartmentIntegrationReview.CreateFreshZip(skeleton.PlanHrms("SmartOffice-HRMS-Review", ct), review, request.ExpectedFingerprint, ct);
    }

    public async Task<RenderedArtifact> PreviewDec01DepartmentTableAsync(GenerationRequest request, CancellationToken ct)
    {
        var registration = registrations.ResolvePage(request.PageId);
        if (registration.ModuleKey != "departments" || request.ChildTabId != registration.DetailTabId)
            throw new GenerationException("DEC01_SQL_REVIEW_SCOPE", "Select the saved Department Detail tab.");
        using var generationInputs = planner.CaptureInputs();
        var snapshot = await repository.LoadModelAsync(request.PageId, ct)
            ?? throw new GenerationException("PAGE_NOT_FOUND", "Saved page not found.");
        var artifact = sql.PreviewDec01DepartmentTable(snapshot, new(registration.ModuleKey, request.PageId, request.ExpectedRevision), ct);
        planner.VerifyCapturedInputs();
        return artifact;
    }

    public async Task<RenderedArtifact> PreviewDec01DepartmentMetadataAsync(GenerationRequest request, CancellationToken ct)
    {
        var registration = registrations.ResolvePage(request.PageId);
        if (registration.ModuleKey != "departments" || request.ChildTabId != registration.DetailTabId)
            throw new GenerationException("DEC01_SQL_REVIEW_SCOPE", "Select the saved Department Detail tab.");
        using var generationInputs = planner.CaptureInputs();
        var snapshot = await repository.LoadModelAsync(request.PageId, ct)
            ?? throw new GenerationException("PAGE_NOT_FOUND", "Saved page not found.");
        var artifact = sql.PreviewDec01DepartmentMetadata(snapshot, new(registration.ModuleKey, request.PageId, request.ExpectedRevision), ct);
        planner.VerifyCapturedInputs();
        return artifact;
    }

    public Task<ProjectGenerationResult> ExecuteAsync(ProjectGenerationRequest request, bool render, CancellationToken ct) =>
        ExecuteAsync(request, render, ct, null);

    // Internal workspace planning seam; callers must validate workspace identity before supplying overrides.
    // No filesystem writes or global registry mutation occur here.
    internal async Task<ProjectGenerationResult> ExecuteAsync(ProjectGenerationRequest request, bool render, CancellationToken ct, PathOverrides? workspaceOverrides, ProjectGenerationResult? bootstrapSkeleton = null, bool dec01ReactReview = false, bool dec01BackendReview = false, ModuleMetadataSnapshot? committedFixture = null)
    {
        if (request.Design is not null)
            throw new GenerationException("WORKSPACE_REQUIRED", "Use the reviewed independent design workspace flow.");
        if (request.ParsedScope != GenerationScope.SelectedArtifacts)
            throw new GenerationException("WORKSPACE_REQUIRED", "Skeleton scopes require the workspace planning API and its validated destination.");
        var requestOverrides = workspaceOverrides?.Copy();
        var requestedTypes = additional.Expand(request.ArtifactTypes ?? []);
        var sqlSelected = requestedTypes.Contains(SqlGenerationService.Selection);
        var curated = request.OutputMode == "CuratedProject";
        if (curated && (workspaceOverrides is not null || !sqlSelected || request.ArtifactTypes is null ||
            !request.ArtifactTypes.Contains("ReactModule") || !request.ArtifactTypes.Contains("CSharpModule")))
            throw new GenerationException("CURATED_SELECTION", "Select the complete React, .NET and SQL layers for a new curated project ZIP.");
        if (sqlSelected && request.OutputMode is not ("GeneratedFilesOnly" or "CuratedProject"))
            throw new GenerationException("SQL_REVIEW_ONLY", "SQL review scripts cannot be overlaid on an uncurated baseline copy.");
        var extended = curated || requestedTypes.Except(GenerationPlanner.SupportedTypes).Any();
        var expectedExtendedFingerprint = extended ? request.ExpectedPlanFingerprint : null;
        var returnArtifacts = render;
        if (extended) { request = request with { ExpectedPlanFingerprint = null }; render = true; }

        if (request.Modules is null || request.ArtifactTypes is null || (request.Modules.Length < 1 || request.Modules.Length > 100) ||
            request.ArtifactTypes.Length is < 1 or > 100 || request.Modules.Any(m => m is null || string.IsNullOrWhiteSpace(m.ExpectedRevision)) ||
            request.Modules.Select(m => m.ModuleId).Distinct().Count() != request.Modules.Length ||
            request.ArtifactTypes.Distinct().Count() != request.ArtifactTypes.Length ||
            requestedTypes.Any(t => !GenerationPlanner.SupportedTypes.Contains(t) && !additional.SupportedKinds().Contains(t) && t != SqlGenerationService.Selection) ||
            request.OutputMode is not ("GeneratedFilesOnly" or "CompleteTargetProject" or "CuratedProject"))
            throw new GenerationException("INVALID_REQUEST", "Select reviewed modules, artifact types, saved revisions and an output mode.");
        using var generationInputs = planner.CaptureInputs();
        var contracts = planner.Contracts();
        if (request.Modules.Any(m => !contracts.Any(c => c.ModuleId == m.ModuleId)))
        {
            // Phase 02 produces module files only. Phase 03 must validate ownership against the
            // actual target and add shared registrations before allowing any workspace Apply.
            if (request.Modules.Length != 1 || workspaceOverrides is not null || bootstrapSkeleton is not null ||
                request.WorkspaceContract is not null || request.InstalledArtifactIds is not null || dec01ReactReview || dec01BackendReview ||
                request.OutputMode != "GeneratedFilesOnly" || !request.ArtifactTypes.Contains("ReactModule") ||
                !request.ArtifactTypes.Contains("CSharpModule") || request.ArtifactTypes.Any(t => t is not ("ReactModule" or "CSharpModule" or "SqlModule")))
                throw new GenerationException("STANDARD_RENDERERS_PENDING", "Select one standard module with complete React and .NET source in GeneratedFilesOnly mode. Workspace Apply, shared registration and mixed generation remain separate gates.");
            // Internal committed-snapshot fixture support exercises the same production Plan/Preview/Download path.
            // HTTP and workspace callers always load the committed snapshot from the repository.
            var resolved = committedFixture is null ? null : ResolveStandardContract(committedFixture, request.Modules[0]);
            var standardResult = await RenderStandardAsync(request.Modules[0], true, sqlSelected, ct, resolved);
            var expected = expectedExtendedFingerprint ?? request.ExpectedPlanFingerprint;
            if (expected is not null && expected != standardResult.Plan.Fingerprint)
                throw new GenerationException("STALE_PLAN", "Committed metadata, physical schema or templates changed. Rebuild the plan.");
            planner.VerifyCapturedInputs();
            return returnArtifacts ? standardResult : standardResult with { Artifacts = [] };
        }
        var selected = request.Modules.OrderBy(m => m.ModuleId, StringComparer.Ordinal).Select(m =>
        {
            var contract = contracts.SingleOrDefault(c => c.ModuleId == m.ModuleId) ?? throw new GenerationException("MODULE_SCOPE", "No reviewed generation contract is registered for this module.");
            var registration = registrations.Resolve(contract.TableId);
            if (m.PageId != registration.PageId) throw new GenerationException("MODULE_SCOPE", "Page does not match registered module.");
            return (Selection: m, Registration: registration);
        }).ToArray();
        var snapshots = await repository.LoadProjectAsync(selected.Select(x => x.Selection.PageId), ct);
        var sqlPreparation = sqlSelected ? sql.Prepare(snapshots, request.Modules, ct) : null;
        additional.ValidateSelection(request.Modules, request.ArtifactTypes);
        additional.ValidateContracts(request.Modules, requestedTypes, snapshots, contracts);
        var overrides = requestOverrides ?? planner.ReadOverrides();
        var inventory = planner.Build([], "selection", overrides);
        var requested = selected.SelectMany(s => requestedTypes.Where(GenerationPlanner.SupportedTypes.Contains).Select(t => GenerationPlanner.Id(s.Selection.ModuleId, t))).ToHashSet(StringComparer.Ordinal);
        var chosen = request.IncludeRelocationDependencies
            ? DependencyGraph.CloseRelocations(inventory, requested, selected.Select(s => s.Selection.ModuleId))
            : requested;
        var prepared = new List<PreparedArtifact>();
        foreach (var entry in selected)
        {
            ct.ThrowIfCancellationRequested();
            var selection = entry.Selection;
            var snapshot = snapshots[selection.PageId];
            var detail = new GenerationRequest(selection.PageId, entry.Registration.DetailTabId, selection.ExpectedRevision);
            foreach (var type in GenerationPlanner.SupportedTypes.Where(t => chosen.Contains(GenerationPlanner.Id(selection.ModuleId, t))))
            {
                object model = type switch
                {
                    "TypeScriptModel" => models.Resolve(snapshot, detail),
                    "FormSchema" => schemas.Resolve(snapshot, detail),
                    "FormTsx" => forms.Resolve(snapshot, detail),
                    "ReactList" => lists.Resolve(snapshot, detail with { ChildTabId = entry.Registration.ListTabId }),
                    "ReactDetail" => details.Resolve(snapshot, detail),
                    _ => throw new GenerationException("ARTIFACT_TYPE", type)
                };
                if (model is FormSchemaGenerationModel schema) schemaValidator.Validate(schema);
                prepared.Add(new(selection.ModuleId, type, model));
            }
        }
        var plan = planner.Build(prepared, GenerationPlanner.Fingerprint(snapshots.OrderBy(s => s.Key).ToArray()), overrides);
        if (chosen.Except(requested).Any())
            plan = plan with { Diagnostics = plan.Diagnostics.Append(new("DEPENDENCY_INCLUDED", "info", "Automatically included relocation dependencies/consumers: " + string.Join(", ", chosen.Except(requested).OrderBy(x => x, StringComparer.Ordinal)))).ToArray() };
        if (request.ExpectedPlanFingerprint is not null && request.ExpectedPlanFingerprint != plan.Fingerprint)
            throw new GenerationException("STALE_PLAN", "Metadata, registry or templates changed. Rebuild the plan.");
        // Confirm reference-only dependencies exist in the pinned target; no reference file is emitted as generated.
        foreach (var entry in plan.Artifacts.Where(a => a.Action == "Generate"))
        {
            foreach (var reference in entry.RequiredSymbols)
            {
                var symbol = plan.Symbols.Single(s => s.SymbolId == reference.SymbolId);
                if (symbol.ArtifactId is { } artifactId)
                {
                    var dependency = plan.Artifacts.Single(a => a.Artifact.ArtifactId == artifactId);
                    if (dependency.Action == "Reference") baseline.Read(dependency.Artifact.OriginalRelativePath);
                }
            }
        }
        baseline.ValidateDestinations(plan.Artifacts.Where(a => a.Action == "Generate").Select(a => a.Artifact));
        if (request.IncludeRelocationDependencies && !DependencyGraph.CloseRelocations(plan, requested, selected.Select(s => s.Selection.ModuleId)).SetEquals(chosen))
            throw new GenerationException("STALE_PLAN", "Dependency selection changed during planning. Rebuild the plan.");
        // Validate extended artifact paths and dependency closure before module template rendering.
        var preflight = additional.PlanAdditions(plan, request.Modules, requestedTypes, request.InstalledArtifactIds, dec01ReactReview, dec01BackendReview);
        if (sqlPreparation is not null) preflight = SqlGenerationService.PlanAdditions(preflight, sqlPreparation);
        var preparedSkeleton = curated ? skeleton.Plan(request.ProjectName ?? "SmartOffice", ct) : bootstrapSkeleton;
        if (preparedSkeleton is not null)
        {
            var combinedPlan = WorkspaceGenerationSource.Combine(preparedSkeleton, new(preflight, [])).Plan;
            DependencyGraph.ValidateCuratedFiles(combinedPlan, combinedPlan.Artifacts.Where(a => a.Action == "Generate").Select(a => a.Artifact.RelativePath));
        }
        if (!render) { planner.VerifyCapturedInputs(); return new(plan, []); }
        var output = new List<RenderedArtifact>();
        foreach (var entry in prepared)
        {
            ct.ThrowIfCancellationRequested();
            var planned = plan.Artifacts.Single(a => a.Artifact.ArtifactId == GenerationPlanner.Id(entry.ModuleId, entry.ArtifactType));
            var selection = selected.Single(s => s.Selection.ModuleId == entry.ModuleId).Selection;
            var snapshot = snapshots[selection.PageId];
            output.Add(RenderPrepared(snapshot, entry, planned, ct));
        }
        // Source and configuration stay pinned; discard output if live inputs changed during this request.
        planner.VerifyCapturedInputs();
        var final = planner.Build(prepared, GenerationPlanner.Fingerprint(snapshots.OrderBy(s => s.Key).ToArray()), overrides);
        if (final.Fingerprint != plan.Fingerprint) throw new GenerationException("STALE_PLAN", "Configuration changed during rendering. Retry.");
        var result = additional.Render(new(plan, output.OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray()),
            snapshots, request.Modules, requestedTypes, contracts, ct, request.InstalledArtifactIds, dec01ReactReview, dec01BackendReview);
        if (sqlSelected) result = sql.Render(result, snapshots, request.Modules, ct, sqlPreparation);
        DependencyGraph.ValidateRenderedPlan(preflight, result.Plan, result.Artifacts.Select(a => a.RelativePath));
        if (curated)
        {
            result = WorkspaceGenerationSource.Combine(preparedSkeleton!, result);
            result = result with { Plan = result.Plan with { Diagnostics = result.Plan.Diagnostics
                .Where(d => d.Code != "DATABASE_SETUP_REQUIRED")
                .Append(new GenerationDiagnostic("SQL_OPERATOR_SETUP", "warning", "Review and execute the generated Fresh/Complete_Setup.sql bundle under database/Review against a new empty test database before running the generated project.")).ToArray() } };
            DependencyGraph.ValidateCuratedFiles(result.Plan, result.Artifacts.Select(a => a.RelativePath));
            WorkspaceCapacity.Validate(result.Artifacts.Count, result.Artifacts.Sum(a => (long)a.Bytes().Length));
        }
        planner.VerifyCapturedInputs();
        if (expectedExtendedFingerprint is not null && expectedExtendedFingerprint != result.Plan.Fingerprint)
            throw new GenerationException("STALE_PLAN", "Additional artifact contract or captured generation inputs changed.");
        return returnArtifacts ? result : result with { Artifacts = [] };
    }
}
