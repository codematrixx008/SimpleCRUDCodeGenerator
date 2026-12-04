using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;

namespace CodeGenerator.Api.Projects;

public sealed record SkeletonFile(string RelativePath, string Sha256, int SizeBytes, bool Binary);
public sealed record SkeletonManifest(int Version, string TargetContract, SkeletonFile[] Files);

/// <summary>Reviewed reusable infrastructure; bytes and substitutions feed the common planner/apply pipeline.</summary>
public sealed class ProjectSkeletonProvider(IHostEnvironment environment, CodeGenerator.Api.Templating.TemplateRepository? templates = null)
{
    internal string TrustedAc01ContentRoot => environment.ContentRootPath;
    public const string HrmsManifestHash = "ff64e08b63c16f2012a9ede02ffb22b28eedde07ca86a3cdbbbad7250c0bee1c";
    public const string HrmsReferenceHash = "fcaa39ff24e58cfd5384a7c487718f9e1aabdd42332ac491c23ccac9a8ea6617";
    private sealed record HrmsFile(string RelativePath, string Operation, string? Sha256, int? SizeBytes, bool GeneratorWriteAllowed);
    private sealed record HrmsManifest(int Version, string TargetContract, string ReferenceSha256, HrmsFile[] Files);

    /// <summary>Exact copy of the reviewed HRMS pack. No template substitutions or SQL execution.</summary>
    public ProjectGenerationResult PlanHrms(string name, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 100)
            throw new WorkspaceException("PROJECT_NAME", "Choose a bounded project name.");
        var pack = Path.Combine(environment.ContentRootPath, "Templates/SmartOffice/Skeleton/HRMS-Dec01");
        var manifestPath = Path.Combine(pack, "manifest.json");
        WorkspacePathValidator.CheckAncestors(manifestPath);
        HistoricalResourceGuard.RequireFile(manifestPath, "historical skeleton");
        var manifestBytes = File.ReadAllBytes(manifestPath);
        if (WorkspaceSourceReader.Hash(manifestBytes) != HrmsManifestHash)
            throw new WorkspaceException("SKELETON_CHANGED", "HRMS Base manifest differs from the reviewed source pack.");
        var manifest = JsonSerializer.Deserialize<HrmsManifest>(manifestBytes, WorkspaceStore.Json)
            ?? throw new WorkspaceException("SKELETON_MANIFEST", "HRMS Base manifest missing.");
        if (manifest.Version != 1 || manifest.TargetContract != WorkspaceTargetContract.HrmsBase ||
            manifest.ReferenceSha256 != HrmsReferenceHash || manifest.Files.Length != 1733 ||
            manifest.Files.Any(f => f.GeneratorWriteAllowed || f.Operation is not ("DirectCopy" or "CopySource" or "MetadataGeneration")))
            throw new WorkspaceException("SKELETON_MANIFEST", "Unreviewed HRMS Base contract.");
        var files = manifest.Files.Where(f => f.Operation != "MetadataGeneration").ToArray();
        if (files.Length != 1707 || files.Any(f => f.SizeBytes is null or < 0 or > WorkspaceSourceReader.MaximumFileBytes || !WorkspaceManifestStore.ValidHash(f.Sha256)))
            throw new WorkspaceException("SKELETON_MANIFEST", "Invalid HRMS Base file inventory.");
        WorkspaceCapacity.Validate(files.Length + 2, files.Sum(f => (long)f.SizeBytes!.Value));
        var registry = new ArtifactRegistry();
        var planned = new List<PlannedArtifact>();
        var rendered = new List<RenderedArtifact>();
        var encoding = new UTF8Encoding(false, true);
        foreach (var file in files.OrderBy(f => f.RelativePath, StringComparer.Ordinal))
        {
            ct.ThrowIfCancellationRequested();
            ArtifactFilePolicy.Validate(file.RelativePath);
            var source = WorkspacePathValidator.ResolveCandidate(Path.Combine(pack, "files"), file.RelativePath);
            var info = new FileInfo(source);
            if (!info.Exists || info.Length != file.SizeBytes)
                throw new WorkspaceException("SKELETON_CHANGED", "HRMS Base source missing or changed: " + file.RelativePath);
            HistoricalResourceGuard.RequireFile(source, "Historical skeleton source: " + file.RelativePath);
            var bytes = File.ReadAllBytes(source);
            if (bytes.Length != file.SizeBytes || WorkspaceSourceReader.Hash(bytes) != file.Sha256)
                throw new WorkspaceException("SKELETON_CHANGED", "HRMS Base source hash changed: " + file.RelativePath);
            var binary = ArtifactFilePolicy.Kind(file.RelativePath) == ArtifactContentKind.Binary;
            var content = binary ? "" : encoding.GetString(bytes).TrimStart('\uFEFF');
            var descriptor = new ArtifactDescriptor("skeleton." + GenerationPlanner.Fingerprint(file.RelativePath),
                "infrastructure", "Skeleton", file.RelativePath, file.RelativePath, null, true, BaselineBacked: false);
            registry.Add(descriptor);
            planned.Add(new(descriptor, "Generate", [], []));
            rendered.Add(new RenderedArtifact("Skeleton", file.RelativePath, content, "HRMS-Base-20261201", file.Sha256!, 0,
                null, null, "hrms-base", [], binary ? "Binary" : "Text", binary ? Convert.ToBase64String(bytes) : null)
                { ExactCopyBytes = bytes });
        }
        // Extra pack files must not become implicit copy inputs.
        var fingerprint = GenerationPlanner.Fingerprint(new { Name = name, ManifestHash = HrmsManifestHash,
            Output = rendered.Select(f => new { f.RelativePath, f.ContentHash }) });
        return new(new(fingerprint, planned, [], [
            new("HRMS_BASE_ONLY", "warning", "Copy-only HRMS Base: Department CRUD and management registration are not yet generated. Legacy module generation is blocked."),
            new("DATABASE_SETUP_REQUIRED", "warning", "Review the installed database scripts and configure an isolated test database; no SQL is executed.")]), rendered);
    }

    /// <summary>Copy the complete AC01 source through the existing artifact/lifecycle engine.</summary>
    public ProjectGenerationResult PlanAc01(string name, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 100)
            throw new WorkspaceException("PROJECT_NAME", "Choose a bounded project name.");
        var files = Ac01Baseline.Verify(environment.ContentRootPath, ct);
        WorkspaceCapacity.Validate(files.Length + 2, files.Sum(f => (long)f.SizeBytes));
        var registry = new ArtifactRegistry();
        var planned = new List<PlannedArtifact>();
        var output = new List<RenderedArtifact>();
        foreach (var file in files)
        {
            var bytes = File.ReadAllBytes(Path.Combine(Ac01Baseline.SourceRoot(environment.ContentRootPath), file.RelativePath));
            var binary = ArtifactFilePolicy.Kind(file.RelativePath) == ArtifactContentKind.Binary;
            var descriptor = new ArtifactDescriptor("skeleton." + GenerationPlanner.Fingerprint(file.RelativePath),
                "infrastructure", "Skeleton", file.RelativePath, file.RelativePath, null, true, BaselineBacked: false);
            registry.Add(descriptor);
            planned.Add(new(descriptor, "Generate", [], []));
            output.Add(new RenderedArtifact("Skeleton", file.RelativePath, binary ? "" : new UTF8Encoding(false, true).GetString(bytes).TrimStart('\uFEFF'),
                Ac01Baseline.Contract, file.Sha256, 0, null, null, "ac01-source", [], binary ? "Binary" : "Text", binary ? Convert.ToBase64String(bytes) : null)
                { ExactCopyBytes = bytes });
        }
        var fingerprint = GenerationPlanner.Fingerprint(new { Name = name, Ac01Baseline.ManifestHash });
        var result = new ProjectGenerationResult(new(fingerprint, planned, [], [
            new("AC01_DESIGNER_SCHEMA_REQUIRED", "warning", "Original AC01 source copied exactly. The approved Designer fresh-schema composition is required before using extended layouts. No SQL is executed."),
            new("AC01_MODULE_ACCEPTANCE_PENDING", "warning", "AC01 module templates and native/runtime acceptance are separate gates.")]), output);
        return Ac01DesignerComposition.Compose(result, environment.ContentRootPath, ct);
    }

    public ProjectGenerationResult PlanBaseProject(string name, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 100) throw new WorkspaceException("PROJECT_NAME", "Choose a bounded project name.");
        var files = BaseProjectProvider.Verify(environment.ContentRootPath, ct);
        WorkspaceCapacity.Validate(files.Length + 2, files.Sum(f => (long)f.SizeBytes));
        var registry = new ArtifactRegistry();
        var planned = new List<PlannedArtifact>();
        var output = new List<RenderedArtifact>();
        foreach (var file in files)
        {
            ct.ThrowIfCancellationRequested();
            var bytes = File.ReadAllBytes(WorkspacePathValidator.ResolveCandidate(BaseProjectProvider.SourceRoot(environment.ContentRootPath), file.RelativePath));
            if (bytes.Length != file.SizeBytes || WorkspaceSourceReader.Hash(bytes) != file.Sha256) throw new WorkspaceException("BASE_PROJECT_CHANGED", file.RelativePath);
            var binary = ArtifactFilePolicy.Kind(file.RelativePath) == ArtifactContentKind.Binary;
            var descriptor = new ArtifactDescriptor("skeleton." + GenerationPlanner.Fingerprint(file.RelativePath),
                "infrastructure", "Skeleton", file.RelativePath, file.RelativePath, null, true, BaselineBacked: false);
            registry.Add(descriptor);
            planned.Add(new(descriptor, "Generate", [], []));
            output.Add(new RenderedArtifact("Skeleton", file.RelativePath, binary ? "" : new UTF8Encoding(false, true).GetString(bytes).TrimStart('\uFEFF'),
                BaseProjectProvider.Contract, file.Sha256, 0, null, null, "base-project-source", [], binary ? "Binary" : "Text", binary ? Convert.ToBase64String(bytes) : null)
                { ExactCopyBytes = bytes });
        }
        var fingerprint = GenerationPlanner.Fingerprint(new { Name = name, BaseProjectProvider.ManifestHash });
        return new(new(fingerprint, planned, [], [
            new("BASE_PROJECT_CLEAN_SOURCE", "warning", "AR03 clean application source copy from BaseProject (BSYNC-V3 B03). Non-deployment verification files are excluded. Review Designer/database migrations manually; no SQL is executed."),
            new("BASE_PROJECT_RUNTIME_PENDING", "warning", "Native build and browser acceptance are separate gates.")]), output);
    }

    public ProjectGenerationResult Plan(string name, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 100) throw new WorkspaceException("PROJECT_NAME", "Choose a bounded project name.");
        var identifier = Regex.Replace(name, "[^A-Za-z0-9-]", "-").Trim('-').ToLowerInvariant();
        if (identifier.Length == 0 || !char.IsAsciiLetter(identifier[0])) throw new WorkspaceException("PROJECT_NAME", "Project name must begin with an ASCII letter.");
        var pack = Path.Combine(environment.ContentRootPath, "Templates/SmartOffice/Skeleton");
        var manifestPath = Path.Combine(pack, "manifest.json");
        WorkspacePathValidator.CheckAncestors(manifestPath);
        HistoricalResourceGuard.RequireFile(manifestPath, "historical skeleton");
        var manifestBytes = File.ReadAllBytes(manifestPath);
        var manifest = JsonSerializer.Deserialize<SkeletonManifest>(manifestBytes, WorkspaceStore.Json)
            ?? throw new WorkspaceException("SKELETON_MANIFEST", "Skeleton manifest missing.");
        if (manifest.Version != 1 || manifest.TargetContract != WorkspaceTargetContract.Current)
            throw new WorkspaceException("SKELETON_MANIFEST", "Unreviewed skeleton contract.");
        WorkspaceCapacity.Validate(manifest.Files.Length + 2, manifest.Files.Sum(f => (long)f.SizeBytes));
        var templateVersion = (templates ?? new CodeGenerator.Api.Templating.TemplateRepository(environment)).Version;
        var registry = new ArtifactRegistry();
        var planned = new List<PlannedArtifact>();
        var rendered = new List<RenderedArtifact>();
        foreach (var file in manifest.Files.OrderBy(f => f.RelativePath, StringComparer.Ordinal))
        {
            ct.ThrowIfCancellationRequested();
            ArtifactFilePolicy.Validate(file.RelativePath);
            var source = Path.Combine(pack, "files", file.RelativePath);
            WorkspacePathValidator.CheckAncestors(source);
            HistoricalResourceGuard.RequireFile(source, "Historical skeleton source: " + file.RelativePath);
            var bytes = File.ReadAllBytes(source);
            if (bytes.Length != file.SizeBytes || WorkspaceSourceReader.Hash(bytes) != file.Sha256)
                throw new WorkspaceException("SKELETON_CHANGED", "Skeleton source differs from its reviewed manifest.");
            var content = file.Binary ? "" : WorkspaceSourceReader.Decode(bytes).Text!;
            if (file.RelativePath == "client/package.json" || file.RelativePath == "client/package-lock.json")
            {
                var document = System.Text.Json.Nodes.JsonNode.Parse(content)!.AsObject();
                document["name"] = identifier;
                if (document["packages"]?[""] is System.Text.Json.Nodes.JsonObject rootPackage) rootPackage["name"] = identifier;
                content = document.ToJsonString(WorkspaceStore.Json) + "\n";
            }
            else if (file.RelativePath == "client/src/app/config/branding.ts")
                content = "export const appBrand = { displayName: " + JsonSerializer.Serialize(name) + ", demoUser: 'User' } as const;\n";
            else if (file.RelativePath == "server/ptsOffice.Api/ptsOffice.Api.csproj")
            {
                var document = System.Xml.Linq.XDocument.Parse(content);
                document.Root!.Add(new System.Xml.Linq.XElement("PropertyGroup", new System.Xml.Linq.XElement("AssemblyName", identifier)));
                content = document.ToString() + "\n";
            }
            if (!file.Binary) bytes = Encoding.UTF8.GetBytes(content);
            var id = file.RelativePath switch
            {
                "client/src/app/generated/modules.ts" => "shared.ReactRegistration",
                "server/ptsOffice.Api/Generated/GeneratedModuleRegistration.cs" => "shared.CSharpRegistration",
                _ => "skeleton." + GenerationPlanner.Fingerprint(file.RelativePath)
            };
            var descriptor = new ArtifactDescriptor(id, "infrastructure", "Skeleton", file.RelativePath, file.RelativePath, null, true, BaselineBacked: false);
            registry.Add(descriptor);
            planned.Add(new(descriptor, "Generate", [], []));
            rendered.Add(new("Skeleton", file.RelativePath, content, templateVersion, WorkspaceSourceReader.Hash(bytes), 0,
                null, null, "skeleton", [], file.Binary ? "Binary" : "Text", file.Binary ? Convert.ToBase64String(bytes) : null));
        }
        var fingerprint = GenerationPlanner.Fingerprint(new
        {
            Name = name,
            TemplateVersion = templateVersion,
            ManifestHash = WorkspaceSourceReader.Hash(manifestBytes),
            Output = rendered.Select(f => new { f.RelativePath, f.ContentHash })
        });
        return new(new(fingerprint, planned, [], [new("DATABASE_SETUP_REQUIRED", "warning", "This skeleton preserves shared identity/auth/GridID infrastructure. Configure the reviewed existing database; fresh SQL setup generation is P13.")]), rendered);
    }
}
