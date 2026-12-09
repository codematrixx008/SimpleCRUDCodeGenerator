using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Closed Dec01 backend review. No workspace write, obsolete options endpoint or shared registration.</summary>
public static class Dec01DepartmentBackendReview
{
    public const string Prefix = "server/ptsOffice.Api/Modules/Departments/";
    public const string TablePath = "database/Tables/011_Department.sql";
    private static readonly Dictionary<string, string> Paths = new(StringComparer.Ordinal)
    {
        ["CSharpControllersDepartmentsController"] = "Controllers/DepartmentsController.cs",
        ["CSharpDataDepartmentRepository"] = "Data/DepartmentRepository.cs",
        ["CSharpDataIAppDepartmentQueries"] = "Data/IDepartmentQueries.cs",
        ["CSharpDataIAppDepartmentWriteRepository"] = "Data/IDepartmentWriteRepository.cs",
        ["CSharpInfrastructureDepartmentHttpRequestReader"] = "Infrastructure/DepartmentHttpRequestReader.cs",
        ["CSharpModelsDepartmentModels"] = "Models/DepartmentModels.cs",
        ["CSharpModelsRequestsDepartmentRequests"] = "Models/Requests/DepartmentRequests.cs",
        ["CSharpServicesDepartmentService"] = "Services/DepartmentService.cs",
        ["CSharpServicesDepartmentWriteParser"] = "Services/DepartmentWriteParser.cs",
        ["CSharpServicesDepartmentWriteRules"] = "Services/DepartmentWriteRules.cs",
        ["CSharpServicesIDepartmentService"] = "Services/IDepartmentService.cs",
    };
    public static string[] ArtifactTypes() => Paths.Keys.ToArray();
    public static bool AllowsPath(string path) => Paths.Values.Any(p => Prefix + p == path);
    public static bool AllowsEntry(ReviewedModuleArtifact entry) => entry.Server && entry.ModuleId == "departments" &&
        Paths.TryGetValue(entry.ArtifactType, out var relative) && entry.RelativePath == Prefix + relative;
    public static string TemplateKey(ReviewedModuleArtifact entry) => entry.ArtifactType is "CSharpControllersDepartmentsController" or "CSharpDataDepartmentRepository" or "CSharpDataIAppDepartmentQueries" or "CSharpModelsDepartmentModels"
        ? "dec01.departments." + entry.ArtifactType : entry.TemplateKey;

    public static void ValidateSelection(IReadOnlyList<ModuleGenerationSelection> modules, HashSet<string> types)
    {
        if (modules.Count != 1 || modules[0].ModuleId != "departments" || modules[0].PageId != 1100 || !types.SetEquals(Paths.Keys))
            throw new GenerationException("DEC01_BACKEND_REVIEW_SCOPE", "Select exactly the eleven reviewed Department backend artifacts.");
    }

    public static void ValidateEntries(IReadOnlyList<ReviewedModuleArtifact> entries)
    {
        if (entries.Count != Paths.Count || !entries.All(AllowsEntry) ||
            !entries.Select(a => a.ArtifactType).ToHashSet(StringComparer.Ordinal).SetEquals(Paths.Keys))
            throw new GenerationException("DEC01_BACKEND_REVIEW_SCOPE", "Backend catalog differs from the reviewed artifact scope.");
    }

    public static IReadOnlyList<RenderedArtifact> Compare(IReadOnlyList<RenderedArtifact> artifacts, BaselineSourceReader baseline)
    {
        if (artifacts.Count != Paths.Count || artifacts.Select(a => a.ArtifactType).Distinct(StringComparer.Ordinal).Count() != Paths.Count ||
            artifacts.Any(a => !Paths.TryGetValue(a.ArtifactType, out var relative) || a.RelativePath != Prefix + relative))
            throw new GenerationException("DEC01_BACKEND_REVIEW_SCOPE", "Only the eleven original Department backend paths are permitted.");
        return artifacts.Select(artifact =>
        {
            var original = baseline.ReadDec01DepartmentPreview(artifact.RelativePath);
            return artifact with { OriginalContent = original.Content, OriginalHash = original.Hash,
                Diagnostics = artifact.Diagnostics.Append(new GenerationDiagnostic("DEC01_BACKEND_REVIEW_ONLY", "warning",
                    "Backend review only. Uses the existing centralized options contract; no shared registration or workspace Apply.")).ToArray() };
        }).OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray();
    }
}
