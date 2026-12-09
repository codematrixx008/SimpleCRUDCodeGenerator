using System.Text.RegularExpressions;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

// This policy deliberately does not grant the legacy GMG scope new write areas.
public static class FreshWorkspacePolicy
{
    public const string Scope = "FreshAR02";
    public const string OutputScope = "GenerationOnly";
    public const string OutputMembership = ".codegen/output-membership.json";
    public static bool AllowsOutputOperation(string path) => AllowsOutputSource(path) || path is ".codegen/manifest.json" or OutputMembership;
    // These package descriptors are never allowed through the existing-project Apply policy.
    public static bool IsOutputBundle(string path) => path is "integration/registrations.json" or "GenerationManifest.json" or "README.md";
    public static bool AllowsOutputSource(string path) => IsOutputBundle(path) || AllowsSource(path) && !IsShared(path) && !path.EndsWith("WriteParser.cs", StringComparison.Ordinal);
    public static string OutputArtifactId(string path) => IsOutputBundle(path) ? "gow.bundle." + path : throw new WorkspaceException("FRESH_ID", "Unknown output descriptor.");
    public static bool IsSql(string path) => Regex.IsMatch(path, @"\Adatabase/Review/GeneratedMetadata/page-[1-9][0-9]*-grid-[1-9][0-9]*\.sql\z");
    public static bool IsShared(string path) => path is SharedRegistrationComposer.Sidebar or SharedRegistrationComposer.GridRuntime or SharedRegistrationComposer.GridTypes or SharedRegistrationComposer.Program or SharedRegistrationComposer.ModuleAudit or SharedRegistrationComposer.RepositoryAudit or "client/src/app/i18n/locales/en/common.json" or "client/src/app/i18n/locales/hi/common.json";
    public static bool AllowsSource(string path) => IsShared(path) || IsSql(path) || IsIndependentDesignSource(path) ||
        Regex.IsMatch(path, @"\Aclient/src/modules/[A-Za-z][A-Za-z0-9]*/(?:ids\.ts|module\.ts|model/[A-Za-z][A-Za-z0-9]*Model\.ts|config/[A-Za-z][A-Za-z0-9]*\.schema\.ts|data/[A-Za-z][A-Za-z0-9]*\.(?:api|provider|route|service|queries)\.ts|pages/[A-Za-z][A-Za-z0-9]*(?:List|Detail)\.tsx|hooks/use[A-Za-z][A-Za-z0-9]*(?:List|Detail)Page\.ts|form/[A-Za-z][A-Za-z0-9]*DetailForm(?:\.tsx|\.generated\.css))\z") ||
        Regex.IsMatch(path, @"\Aserver/ptsOffice\.Api/Modules/[A-Za-z][A-Za-z0-9]*/(?:Models/[A-Za-z][A-Za-z0-9]*Models\.cs|Models/Requests/[A-Za-z][A-Za-z0-9]*Requests\.cs|Data/[A-Za-z][A-Za-z0-9]*Repository\.cs|Services/[A-Za-z][A-Za-z0-9]*(?:Service|WriteRules|WriteParser)\.cs|Controllers/[A-Za-z][A-Za-z0-9]*Controller\.cs|Infrastructure/[A-Za-z][A-Za-z0-9]*HttpRequestReader\.cs)\z");
    // Scoped new design artifacts; never grant writes to common framework or unrelated files.
    public static bool IsIndependentDesignSource(string path) => Regex.IsMatch(path,
        @"\Aclient/src/modules/[A-Za-z][A-Za-z0-9]*/(?:sections/[A-Z][A-Za-z0-9]*(?:\.tsx|\.generated\.css)|form/[A-Z][A-Za-z0-9]*SectionCrudForm(?:\.tsx|\.generated\.css)|hooks/use[A-Z][A-Za-z0-9]*SectionCrudForm\.ts|config/[A-Z][A-Za-z0-9]*SectionCrudForm\.schema\.ts)\z");
    public static bool IsSectionRename(string artifactId, string path) => Regex.IsMatch(artifactId, @"\Afresh\.design\.[1-9][0-9]*\.SG01\z") &&
        Regex.IsMatch(path, @"\Aclient/src/modules/[A-Za-z][A-Za-z0-9]*/sections/[A-Z][A-Za-z0-9]*\.tsx\z");
    public static bool AllowsOperation(string path) => AllowsSource(path) || path is ".codegen/project.json" or ".codegen/manifest.json";
    public static bool Allows(WorkspaceContext workspace, string path) => WorkspaceTargetContract.IsBaseProject(workspace.TargetContract) && AllowsOperation(path);
    public static string ArtifactId(int pageId, string templateId, string path) => IsShared(path) ? "fresh.shared." + templateId : IsSql(path) ? "fresh.sql." + Path.GetFileNameWithoutExtension(path) : $"fresh.page.{pageId}.{templateId}";
    public static string ArtifactId(int selectedPageId, string templateId, string path, int? ownerDesignPageId)
    {
        // Historical GLC stylesheet identities retained for safe owned-artifact retirement.
        // The canonical FLP renderer cannot create these artifacts.
        // Never grant an arbitrary authored stylesheet a generated identity.
        if (path.EndsWith(".generated.css", StringComparison.Ordinal) || templateId.EndsWith("CSS", StringComparison.Ordinal))
        {
            var valid = templateId switch
            {
                "R05CSS" => Regex.IsMatch(path,@"\Aclient/src/modules/[A-Za-z][A-Za-z0-9]*/form/[A-Za-z][A-Za-z0-9]*DetailForm\.generated\.css\z"),
                "SG01CSS" => Regex.IsMatch(path,@"\Aclient/src/modules/[A-Za-z][A-Za-z0-9]*/sections/[A-Z][A-Za-z0-9]*\.generated\.css\z"),
                "SG03CSS" => Regex.IsMatch(path,@"\Aclient/src/modules/[A-Za-z][A-Za-z0-9]*/form/[A-Z][A-Za-z0-9]*SectionCrudForm\.generated\.css\z"),
                _ => false
            };
            if (!valid || (ownerDesignPageId ?? selectedPageId) <= 0 || templateId != "R05CSS" && ownerDesignPageId is null)
                throw new WorkspaceException("FRESH_ID", "Invalid generated stylesheet identity.");
            return templateId == "R05CSS" ? ArtifactId(ownerDesignPageId ?? selectedPageId,templateId,path) : $"fresh.design.{ownerDesignPageId}.{templateId}";
        }
        if (ownerDesignPageId is null)
        {
            if (IsIndependentDesignSource(path)) throw new WorkspaceException("FRESH_ID", "Independent design output requires its saved owner identity.");
            return ArtifactId(selectedPageId, templateId, path);
        }
        // Ordinary dependency files use exactly the same artifact identity as generating that Page directly.
        if (ownerDesignPageId > 0 && AllowsSource(path) && !IsShared(path) && !IsSql(path) && !IsIndependentDesignSource(path) &&
            (Regex.IsMatch(templateId,@"\A(?:R(?:0[1-9]|1[0-4])|B0[1-9])\z") || templateId == "C01" && path.EndsWith("WriteParser.cs", StringComparison.Ordinal)))
            return ArtifactId(ownerDesignPageId.Value, templateId, path);
        if (ownerDesignPageId <= 0 || !IsIndependentDesignSource(path) || templateId is not ("SG01" or "SG02" or "SG03" or "SG04"))
            throw new WorkspaceException("FRESH_ID", "Invalid independent design artifact identity.");
        return $"fresh.design.{ownerDesignPageId}.{templateId}";
    }
    public static bool ApplyEnabled(WorkspaceContext w,IConfiguration c,IHostEnvironment e)=>TestApplyEnabled(w,c,e)||c.GetValue<bool>("Workspaces:EnableFreshApply")&&c.GetValue<bool>("Workspaces:EnableFilesystem")&&w.Mode=="Existing"&&w.LocalApproval&&WorkspaceTargetContract.IsBaseProject(w.TargetContract);
    // Off by default. Local operator must explicitly configure a single disposable clone AFTER native acceptance.
    public static bool TestApplyEnabled(WorkspaceContext workspace, IConfiguration config, IHostEnvironment environment)
    {
        var root = config["Workspaces:FreshApplyTestRoot"];
        return environment.IsDevelopment() && config.GetValue<bool>("Workspaces:EnableFilesystem") && config.GetValue<bool>("Workspaces:EnableLocalSetup") &&
            config.GetValue<bool>("Workspaces:EnableFreshTestApply") && workspace.Mode == "Existing" && workspace.LocalApproval &&
            WorkspaceTargetContract.IsBaseProject(workspace.TargetContract) && !string.IsNullOrWhiteSpace(root) && Path.IsPathFullyQualified(root) &&
            string.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(root)), Path.TrimEndingDirectorySeparator(Path.GetFullPath(workspace.RootPath)), OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal);
    }
}
