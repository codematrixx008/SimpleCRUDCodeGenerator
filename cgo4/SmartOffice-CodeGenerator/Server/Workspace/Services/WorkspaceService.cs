using CodeGenerator.Api.Bootstrap;
using CodeGenerator.Api.CodeGeneration.Metadata;
using System.Text.Json;
using CodeGenerator.Api.Generation.Planners;

namespace CodeGenerator.Api.Projects;

public sealed class WorkspaceService(WorkspaceStore store, WorkspacePathValidator paths, WorkspaceManifestStore manifests, BootstrapOperationStore? bootstrap = null)
{
    public WorkspaceValidation Validate(WorkspaceRegistration request) => ValidateCore(request, false);

    internal WorkspaceValidation ValidateLocal(WorkspaceRegistration request) => ValidateCore(request, true);

    private WorkspaceValidation ValidateCore(WorkspaceRegistration request, bool local)
    {
        if (local && !paths.LocalSetupEnabled)
            throw new WorkspaceException("LOCAL_SETUP_DISABLED", "Local development setup is disabled.", 403);
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Length > 100 ||
            request.Mode is not ("New" or "Existing" or WorkspaceModes.GenerationOnly) || !WorkspaceTargetContract.IsSupported(request.TargetContract) ||
            request.MetadataScope != "DefaultConnection")
            throw new WorkspaceException("WORKSPACE_CONTRACT", "Choose a name, a supported workspace mode and target/metadata scope.");
        if (request.Mode == WorkspaceModes.GenerationOnly)
        {
            if (request.TargetContract != WorkspaceTargetContract.BaseProject || request.OutputStorage is not ("LocalFolder" or "Managed"))
                throw new WorkspaceException("WORKSPACE_CONTRACT", "Choose an output storage kind and the BaseProject-compatible emission profile.");
            if (request.OutputStorage == "Managed")
            {
                if (!string.IsNullOrWhiteSpace(request.RootPath)) throw new WorkspaceException("WORKSPACE_PATH", "Managed output paths are allocated by the server.");
                return new(paths.PrepareManagedOutputRoot(local), request.MetadataScope, "A private empty output folder will be allocated on save. No bootstrap copy.");
            }
            var output = local ? paths.CandidateRoot(request.RootPath) : paths.Root(request.RootPath);
            if (local) paths.PrepareDefaultParent(output, request.Mode);
            ValidateOutputRoot(output);
            return new(output, request.MetadataScope, "Empty output folder; metadata baseline captured on save. No bootstrap copy.");
        }
        if (request.OutputStorage is not null) throw new WorkspaceException("WORKSPACE_CONTRACT", "Output storage applies only to Generation Only.");
        var root = local ? paths.CandidateRoot(request.RootPath) : paths.Root(request.RootPath);
        if (store.List().Any(w => WorkspaceModes.IsOutput(w) && WorkspacePathValidator.Overlaps(w.RootPath, root)))
            throw new WorkspaceException("WORKSPACE_OUTPUT_OVERLAP", "A Real Project cannot overlap a registered output workspace.", 409);
        if (File.Exists(root)) throw new WorkspaceException("WORKSPACE_PATH", "Destination is a file.");
        if (request.Mode == "New")
        {
            if (local) paths.PrepareDefaultParent(root, request.Mode);
            if (Directory.Exists(root) && Directory.EnumerateFileSystemEntries(root).Any())
                throw new WorkspaceException("WORKSPACE_NOT_EMPTY", "New mode requires an empty or nonexistent destination.");
        }
        else if (!Directory.Exists(WorkspacePathValidator.ResolveCandidate(root, "client/src")) ||
                 !File.Exists(WorkspacePathValidator.ResolveCandidate(root, "server/ptsOffice.Api/ptsOffice.Api.csproj")) ||
                 !File.Exists(WorkspacePathValidator.ResolveCandidate(root, "client/package.json")))
            throw new WorkspaceException("WORKSPACE_IDENTITY", "Existing mode requires a recognized SmartOffice client and API root.");
        if (request.Mode == "Existing")
        {
            var identity = ReadPortableIdentity(root);
            BootstrapPortableReceipt.ReadCommitted(root, identity.Id);
        }
        return new(root, "DefaultConnection", request.Mode == "New"
            ? "New workspace is ready for reviewed skeleton initialization. Preview does not create project files."
            : "Existing SmartOffice project validated.");
    }

    private void ValidateOutputRoot(string root)
    {
        paths.ProtectOutputState(root);
        if (store.List().Any(w => WorkspacePathValidator.Overlaps(w.RootPath, root)))
            throw new WorkspaceException("WORKSPACE_OUTPUT_OVERLAP", "Choose a separate empty directory or select an existing registration.", 409);
        if (File.Exists(root) || Directory.Exists(root) && Directory.EnumerateFileSystemEntries(root).Any())
            throw new WorkspaceException("WORKSPACE_NOT_EMPTY", "Generation Only requires an empty or nonexistent output directory.");
        if (!Directory.Exists(Path.GetDirectoryName(root))) throw new WorkspaceException("WORKSPACE_PATH", "Create the output parent directory first.");
    }

    public Task<WorkspaceContext> RegisterOutputAsync(WorkspaceRegistration request, bool local,
        GenerationMetadataReader reader, CancellationToken ct) => RegisterOutputAsync(request, local, reader.ReadProjectAsync, ct);

    internal async Task<WorkspaceContext> RegisterOutputAsync(WorkspaceRegistration request, bool local,
        Func<CancellationToken, Task<ProjectGenerationSnapshot>> capture, CancellationToken ct)
    {
        if (request.Mode != WorkspaceModes.GenerationOnly) throw new WorkspaceException("WORKSPACE_CONTRACT", "Output registration requires Generation Only.");
        var validation = ValidateCore(request, local);
        var id = Guid.NewGuid().ToString("N");
        var root = request.OutputStorage == "Managed" ? paths.CandidateRoot(Path.Combine(validation.CanonicalRoot, id)) : validation.CanonicalRoot;
        ValidateOutputRoot(root);
        // Capture first: a SQL failure cannot create or activate an incomplete registration.
        var snapshot = await CaptureOutputMetadataAsync(capture, ct);
        ct.ThrowIfCancellationRequested();
        var workspace = new WorkspaceContext(id, 1, request.Name.Trim(), root, request.Mode, request.TargetContract,
            request.MetadataScope, new PathOverrides(new(), new()), id, "OutputReady", LocalApproval: local, OutputStorage: request.OutputStorage);
        var createdOutput = false;
        var stateCreated = false;
        return store.Register(workspace, w =>
        {
            if (local || w.OutputStorage == "Managed") paths.CandidateRoot(w.RootPath);
            else paths.Root(w.RootPath);
            ValidateOutputRoot(w.RootPath);
            if (w.OutputStorage == "Managed" && !paths.IsManagedOutput(w.RootPath)) throw new WorkspaceException("WORKSPACE_PATH", "Managed location changed.", 409);
            ct.ThrowIfCancellationRequested();
            createdOutput = !Directory.Exists(w.RootPath);
            Directory.CreateDirectory(w.RootPath);
            if (Directory.EnumerateFileSystemEntries(w.RootPath).Any()) throw new WorkspaceException("WORKSPACE_NOT_EMPTY", "Output directory changed during creation.", 409);
            new GenerationOnlyWorkspaceState(store).Initialize(w, snapshot);
            stateCreated = true;
        }, w =>
        {
            // Best-effort cleanup of our own completed baseline, never recursive deletion or removal of user files.
            try
            {
                if (stateCreated)
                {
                    var stateRoot = store.PrivateStateRoot(w.WorkspaceId);
                    File.Delete(WorkspacePathValidator.ResolveCandidate(stateRoot, "baseline.json"));
                    if (!Directory.EnumerateFileSystemEntries(stateRoot).Any()) Directory.Delete(stateRoot);
                }
                if (createdOutput)
                {
                    paths.CandidateRoot(w.RootPath);
                    if (Directory.Exists(w.RootPath) && !Directory.EnumerateFileSystemEntries(w.RootPath).Any()) Directory.Delete(w.RootPath);
                }
            }
            catch (IOException) { /* Retain unexpected files or inaccessible state. */ }
            catch (UnauthorizedAccessException) { /* Retain unexpected files or inaccessible state. */ }
            catch (WorkspaceException) { /* Preserve changed path identity. */ }
        });
    }

    internal static async Task<ProjectGenerationSnapshot> CaptureOutputMetadataAsync(Func<CancellationToken, Task<ProjectGenerationSnapshot>> capture, CancellationToken ct)
    {
        try { return await capture(ct); }
        catch (Microsoft.Data.SqlClient.SqlException ex)
        {
            // Detailed SQL exception stays in server diagnostics, not the browser.
            System.Diagnostics.Trace.TraceError("Generation Only metadata capture failed: {0}", ex);
            var message = ex.Number switch
            {
                207 => "Required metadata columns are missing. Verify database migrations 58, 59 and 61; execute the setup against the configured database.",
                208 => "Required metadata tables are missing. Verify AR03 BaseProject and Code Generator migrations.",
                18456 or 4060 => "Cannot open the configured metadata database. Verify connection settings and permissions.",
                -2 => "Metadata database timed out. Verify SQL Server availability and retry.",
                _ => $"Cannot capture committed metadata (SQL error {ex.Number}). Check server diagnostics and database setup."
            };
            throw new WorkspaceException("OUTPUT_METADATA_UNAVAILABLE",message,409);
        }
        catch (InvalidOperationException ex) { throw new WorkspaceException("OUTPUT_METADATA_INVALID",ex.Message,409); }
    }

    public WorkspaceContext Register(WorkspaceRegistration request) => RegisterCore(request, false);

    internal WorkspaceContext RegisterLocal(WorkspaceRegistration request) => RegisterCore(request, true);

    private WorkspaceContext RegisterCore(WorkspaceRegistration request, bool local)
    {
        if (request.Mode == WorkspaceModes.GenerationOnly) throw new WorkspaceException("OUTPUT_BASELINE_REQUIRED", "Use metadata-aware output registration.");
        var validation = ValidateCore(request, local);
        var identity = ReadPortableIdentity(validation.CanonicalRoot);
        var contract = identity.Contract ?? (request.Mode == "New"
            ? request.TargetContract
            : HasBaseProjectContract(validation.CanonicalRoot) ? WorkspaceTargetContract.BaseProject
            : HasAc01Contract(validation.CanonicalRoot) ? WorkspaceTargetContract.Ac01
            : HasHrmsContract(validation.CanonicalRoot) ? WorkspaceTargetContract.HrmsBase : request.TargetContract);
        if (request.Mode == "Existing" && HasBaseProjectContract(validation.CanonicalRoot) != WorkspaceTargetContract.IsBaseProject(contract))
            throw new WorkspaceException("BASE_PROJECT_CONTRACT_REVIEW", "BaseProject-compatible source and portable project contract must agree. Review the target identity; do not relabel a historical workspace.", 409);
        var workspace = new WorkspaceContext(Guid.NewGuid().ToString("N"), 1, request.Name.Trim(), validation.CanonicalRoot,
            request.Mode, contract, request.MetadataScope, new PathOverrides(new(), new()),
            identity.Id ?? Guid.NewGuid().ToString("N"), LocalApproval: local);
        return store.Register(workspace);
    }

    public WorkspaceContext Get(string id, int? revision = null) => GetCore(id, revision, false);

    // Session/status readers may see an interrupted bootstrap, but normal generation,
    // registry and transaction routes must not interpret partial portable state as Existing.
    public WorkspaceContext GetForSession(string id, int? revision = null) => GetCore(id, revision, true);

    private WorkspaceContext GetCore(string id, int? revision, bool allowPending)
    {
        var workspace = store.Get(id);
        paths.Root(workspace.RootPath);
        if (revision is not null && revision != workspace.Revision)
            throw new WorkspaceException("STALE_WORKSPACE", "Workspace configuration changed. Reload it.", 409);
        if (WorkspaceModes.IsOutput(workspace))
        {
            if (!allowPending) throw new WorkspaceException("OUTPUT_GENERATION_NOT_ENABLED", "Generation Only publication is not enabled in this checkpoint. Use the output-preview route.", 409);
            paths.ProtectOutputState(workspace.RootPath);
            if (workspace.TargetContract != WorkspaceTargetContract.BaseProject || workspace.ProjectId != workspace.WorkspaceId ||
                workspace.OutputStorage is not ("LocalFolder" or "Managed") || !Directory.Exists(workspace.RootPath) ||
                (workspace.OutputStorage == "Managed" && !paths.IsManagedOutput(workspace.RootPath)) ||
                Directory.Exists(WorkspacePathValidator.ResolveCandidate(workspace.RootPath, ".codegen")) ||
                File.Exists(WorkspacePathValidator.ResolveCandidate(workspace.RootPath, ".codegen")))
                throw new WorkspaceException("WORKSPACE_IDENTITY", "Output workspace identity or location changed.", 409);
            new GenerationOnlyWorkspaceState(store).Read(workspace);
            return workspace;
        }
        var bootstrapOperation = bootstrap?.Read(workspace);
        if (bootstrapOperation is { Pending: true } pending)
        {
            if (!allowPending) throw new WorkspaceException("BOOTSTRAP_PENDING", "Finish or recover the pending initialization before using generation or registry operations.", 409);
            return workspace with { Mode = "New", Readiness = pending.State == "Cancelled" ? "Cancelled" : "RecoveryRequired" };
        }
        var identity = ReadPortableIdentity(workspace.RootPath);
        var portableId = identity.Id;
        if (bootstrapOperation is { State: "Committed" } local) BootstrapPortableReceipt.RequireLocalMatch(workspace.RootPath, local);
        else BootstrapPortableReceipt.ReadCommitted(workspace.RootPath, portableId);
        if (bootstrapOperation is { State: "Committed" } committed && portableId != committed.ProjectId)
            throw new WorkspaceException("BOOTSTRAP_COMMITTED_IDENTITY", "Committed initialization identity is missing or changed. Preserve the target and inspect workspace history.", 409);
        if ((workspace.Mode == "Existing" || portableId is not null) && HasBaseProjectContract(workspace.RootPath) != WorkspaceTargetContract.IsBaseProject(workspace.TargetContract))
            throw new WorkspaceException("BASE_PROJECT_CONTRACT_REVIEW", "BaseProject-compatible source and workspace identity differ. Re-register a reviewed target.", 409);
        if (!WorkspaceTargetContract.IsBaseProject(workspace.TargetContract) && !WorkspaceTargetContract.IsAc01(workspace.TargetContract) && HasAc01Contract(workspace.RootPath))
            throw new WorkspaceException("AC01_CONTRACT_REVIEW", "AC01 source requires its matching target contract; re-register the project without relabeling an older target.", 409);
        if (!WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract) && HasHrmsContract(workspace.RootPath))
            throw new WorkspaceException("HRMS_CONTRACT_REVIEW", "This Dec01 HRMS source is not a BSYNC target. Use a new HRMS workspace; legacy module output is blocked.", 409);
        if (!WorkspaceTargetContract.IsSupported(workspace.TargetContract) ||
            (identity.Contract is not null && identity.Contract != workspace.TargetContract))
            throw new WorkspaceException("PROJECT_IDENTITY", "The portable target contract differs from this registration.", 409);
        if (workspace.ProjectId is not null && portableId is not null && workspace.ProjectId != portableId)
            throw new WorkspaceException("PROJECT_IDENTITY", "The portable project identity differs from this registration. Review the destination before continuing.", 409);
        var contract = workspace.TargetContract;
        workspace = workspace with
        {
            TargetContract = contract,
            ProjectId = workspace.ProjectId ?? portableId ?? workspace.WorkspaceId,
            ProjectName = identity.Name ?? workspace.ProjectName,
            Mode = portableId is not null ? "Existing" : workspace.Mode,
            Readiness = portableId is not null ? "Initialized" : workspace.Readiness
        };
        if (revision is not null && revision != workspace.Revision)
            throw new WorkspaceException("STALE_WORKSPACE", "Workspace configuration changed. Reload it.", 409);
        // Portable tracked ownership wins over a machine-local path preference after restart.
        var manifest = manifests.Read(workspace);
        var overrides = workspace.Overrides.Copy();
        foreach (var artifact in manifest.Artifacts.Values.Where(a => GenerationPlanner.SupportedTypes.Any(type => a.ArtifactId.EndsWith("." + type, StringComparison.Ordinal))))
            overrides.Artifacts[artifact.ArtifactId] = artifact.RelativePath;
        return workspace with { Overrides = overrides };
    }

    public void ValidateBootstrap(WorkspaceContext workspace)
    {
        if (WorkspaceModes.IsOutput(workspace)) throw new WorkspaceException("BOOTSTRAP_CONTRACT", "Generation Only cannot bootstrap.", 409);
        if (workspace.Mode != "New") return;
        paths.Root(workspace.RootPath);
        if (!Directory.Exists(workspace.RootPath)) return;
        if (Directory.EnumerateFileSystemEntries(workspace.RootPath).Any(path =>
            workspace.Readiness != "Initializing" || Path.GetFileName(path) != ".codegen"))
            throw new WorkspaceException("WORKSPACE_NOT_EMPTY", "New destination changed after registration; preserve unexpected files and choose an empty root.", 409);
    }

    public void ReserveBootstrap(WorkspaceContext workspace)
    {
        if (WorkspaceModes.IsOutput(workspace)) throw new WorkspaceException("BOOTSTRAP_CONTRACT", "Generation Only cannot bootstrap.", 409);
        if (workspace.Mode != "New") return;
        ValidateBootstrap(workspace);
        store.Save(workspace with { Readiness = "Initializing" });
    }

    public IReadOnlyList<WorkspaceContext> List() => store.List().Select(w => GetForSession(w.WorkspaceId)).ToArray();

    // Dec01 introduced this central provider and its server endpoint. Do not treat an
    // unmarked reference or manually copied Base as the legacy BSYNC target.
    internal static bool HasBaseProjectContract(string root)
    {
        // Structural contract recognition, not equality of the selected developer workspace.
        string? Read(string relative)
        {
            var path = WorkspacePathValidator.ResolveCandidate(root, relative);
            return File.Exists(path) && new FileInfo(path).Length <= 1_000_000 ? File.ReadAllText(path) : null;
        }
        var db = Read("server/ptsOffice.Api/Infrastructure/Database/DbExecutor.cs");
        var write = Read("server/ptsOffice.Api/Shared/Application/WriteExecution.cs");
        var program = Read("server/ptsOffice.Api/Program.cs");
        return db is not null && db.Contains("class DbExecutor(", StringComparison.Ordinal) && db.Contains("EnsureTransaction(bool masterData", StringComparison.Ordinal) &&
            write is not null && write.Contains("Func<CancellationToken, Task<T>>", StringComparison.Ordinal) && !write.Contains("IWriteSession", StringComparison.Ordinal) &&
            program is not null && program.Contains("AddScoped<DbExecutor>()", StringComparison.Ordinal) &&
            program.Contains("AddScoped<IWriteExecutor>(sp => sp.GetRequiredService<DbExecutor>())", StringComparison.Ordinal) &&
            File.Exists(WorkspacePathValidator.ResolveCandidate(root, "client/packages/grid-query-core/src/application-grid-ids.mjs"));
    }

    internal static bool HasAc01Contract(string root) =>
        File.Exists(WorkspacePathValidator.ResolveCandidate(root, "APPLICATION_APP_CHOICE_RULES.md")) &&
        File.Exists(WorkspacePathValidator.ResolveCandidate(root, "server/ptsOffice.Api/Modules/Departments/Data/IDepartmentRepository.cs"));

    internal static bool HasHrmsContract(string root) =>
        File.Exists(WorkspacePathValidator.ResolveCandidate(root, "client/src/framework/dropdowns/dropdownOptions/DropdownOptionsProvider.tsx")) &&
        File.Exists(WorkspacePathValidator.ResolveCandidate(root, "server/ptsOffice.Api/Modules/DropdownOptions/Controllers/DropdownOptionsController.cs"));

    private static (string? Id, string? Name, string? Contract) ReadPortableIdentity(string root)
    {
        var project = Path.Combine(root, ".codegen", "project.json");
        var manifest = Path.Combine(root, ".codegen", "manifest.json");
        var hasProject = File.Exists(project);
        var candidate = hasProject ? project : manifest;
        if (!File.Exists(candidate)) return (null, null, null);
        WorkspacePathValidator.CheckAncestors(candidate);
        if (new FileInfo(candidate).Length > WorkspaceCapacity.MaximumStateBytes)
            throw new WorkspaceException("PROJECT_IDENTITY", "Project identity state is too large.");
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllBytes(candidate));
            var data = doc.RootElement;
            if (data.ValueKind != JsonValueKind.Object)
                throw new WorkspaceException("PROJECT_IDENTITY", "Portable project identity is invalid.");
            string? ReadString(JsonElement element, string property) =>
                element.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
            var id = ReadString(data, "projectId") ?? (hasProject ? null : ReadString(data, "workspaceId"));
            if (!Guid.TryParseExact(id, "N", out _))
                throw new WorkspaceException("PROJECT_IDENTITY", "Portable project identity is invalid.");
            if (!hasProject) return (id, null, ReadString(data, "targetContract") is { } legacyContract && WorkspaceTargetContract.IsSupported(legacyContract) ? legacyContract : null); // M02 manifest import remains supported.
            var name = ReadString(data, "name");
            if (!data.TryGetProperty("version", out var version) || version.ValueKind != JsonValueKind.Number || !version.TryGetInt32(out var number) || number != 2 ||
                !WorkspaceTargetContract.IsSupported(ReadString(data, "targetContract")) || ReadString(data, "metadataScope") != "DefaultConnection" ||
                string.IsNullOrWhiteSpace(name) || name.Length > 100 ||
                !data.TryGetProperty("layout", out var layout) || layout.ValueKind != JsonValueKind.Object ||
                ReadString(layout, "clientRoot") != "client" || ReadString(layout, "apiProject") != "server/ptsOffice.Api/ptsOffice.Api.csproj" ||
                ReadString(layout, "rootNamespace") != "ptsOffice.Api")
                throw new WorkspaceException("PROJECT_IDENTITY", "Portable project layout or contract is not supported.");
            return (id, name, ReadString(data, "targetContract"));
        }
        catch (JsonException) { throw new WorkspaceException("PROJECT_IDENTITY", "Portable project identity is corrupt."); }
    }
}
