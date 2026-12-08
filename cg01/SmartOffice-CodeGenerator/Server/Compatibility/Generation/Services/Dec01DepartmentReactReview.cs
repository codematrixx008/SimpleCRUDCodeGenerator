using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Read-only pilot; excludes protected popups, retired lookup and shared registrations.</summary>
public static class Dec01DepartmentReactReview
{
    public const string ToolbarPath = "client/src/framework/pageFramework/toolbar/toolbarDefaults.ts";
    public const string Prefix = "client/src/modules/departments/";
    private static readonly Dictionary<string, string> Paths = new(StringComparer.Ordinal)
    {
        ["FormSchema"] = "config/department.schema.ts", ["FormTsx"] = "form/DepartmentDetailForm.tsx",
        ["TypeScriptModel"] = "model/DepartmentModel.ts", ["ReactList"] = "pages/DepartmentList.tsx",
        ["ReactDetail"] = "pages/DepartmentDetail.tsx", ["Ids"] = "ids.ts",
        ["ListHook"] = "hooks/useDepartmentListPage.ts", ["DetailHook"] = "hooks/useDepartmentDetailPage.ts",
        ["Api"] = "data/department.api.ts", ["Provider"] = "data/department.provider.ts",
        ["Queries"] = "data/department.queries.ts", ["Service"] = "data/department.service.ts",
        ["Route"] = "data/department.route.ts", ["Module"] = "module.ts"
    };
    public static string[] ArtifactTypes() => Paths.Keys.ToArray();
    public static bool AllowsPath(string path) => Paths.Values.Any(p => Prefix + p == path);

    public static IReadOnlyList<RenderedArtifact> Compare(IReadOnlyList<RenderedArtifact> artifacts, BaselineSourceReader baseline)
    {
        if (artifacts.Count != Paths.Count || artifacts.Select(a => a.ArtifactType).Distinct(StringComparer.Ordinal).Count() != Paths.Count ||
            artifacts.Any(a => !Paths.TryGetValue(a.ArtifactType, out var relative) || a.RelativePath != Prefix + relative))
            throw new GenerationException("DEC01_REACT_REVIEW_SCOPE", "The Department review requires the original 14 artifact paths; relocation, popups and registration are not included.");
        return artifacts.Select(artifact =>
        {
            var original = baseline.ReadDec01DepartmentPreview(artifact.RelativePath);
            return artifact with { OriginalContent = original.Content, OriginalHash = original.Hash,
                Diagnostics = artifact.Diagnostics.Append(new GenerationDiagnostic("DEC01_REACT_REVIEW_ONLY", "warning",
                    "Reviewed React artifact only. Protected popups, shared registration, backend and workspace Apply are not included.")).ToArray() };
        }).OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray();
    }
}
