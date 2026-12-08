using CodeGenerator.Api.Projects;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.CodeGeneration.Output;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

internal static class ExternalBootstrapChecks
{
    internal static void Run(bool reference)
    {
        var temp = Path.Combine(Path.GetTempPath(), "cg-bpe-" + Guid.NewGuid().ToString("N"));
        var generator = Path.Combine(temp, "generator");
        var target = Path.Combine(temp, "target");
        var pack = Path.Combine(temp, "external-pack");
        Directory.CreateDirectory(generator);
        Directory.CreateDirectory(target);
        Directory.CreateDirectory(pack);
        try
        {
            using var host = new HostBuilder().UseContentRoot(generator).UseEnvironment(Environments.Development).Build();
            var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workspaces:ApprovedRoots:0"] = temp,
                ["Workspaces:EnableFilesystem"] = "true", ["Workspaces:EnableLocalSetup"] = "true"
            }).Build();
            var env = host.Services.GetRequiredService<IHostEnvironment>();
            var store = new WorkspaceStore(env, config);
            var paths = new WorkspacePathValidator(config, env, store);
            var workspace = new WorkspaceContext(Guid.NewGuid().ToString("N"), 1, "BPE test", target, "Existing",
                WorkspaceTargetContract.BaseProject, "DefaultConnection", new(new(), new()));
            var reader = new WorkspaceSourceReader(paths);
            Require(paths.Root(target) == target, "Existing with no configured bootstrap source");
            Reject("BOOTSTRAP_SOURCE_MISSING", () => paths.RequireBootstrapSourceRoot(target));
            var siblingPack = Path.Combine(temp, "BootstrapSource");
            Directory.CreateDirectory(siblingPack);
            Require(paths.RequireBootstrapSourceRoot(target) == siblingPack, "Default sibling bootstrap source resolution");
            config["Workspaces:BootstrapSourceRoot"] = Path.Combine(temp, "missing");
            Require(paths.Root(target) == target, "Existing with unavailable configured bootstrap source");
            Reject("BOOTSTRAP_SOURCE_MISSING", () => paths.RequireBootstrapSourceRoot(target));
            config["Workspaces:BootstrapSourceRoot"] = pack;
            Require(paths.RequireBootstrapSourceRoot(target) == pack, "Explicit source resolution");
            Reject("BOOTSTRAP_SOURCE_INVALID", () => BaseProjectProvider.ReadInventory(pack));
            Reject("WORKSPACE_PROTECTED", () => paths.Root(pack));
            Reject("WORKSPACE_PROTECTED", () => paths.Root(Path.Combine(pack, "child")));
            Reject("WORKSPACE_PROTECTED", () => paths.Root(temp));
            config["Workspaces:BootstrapSourceRoot"] = generator;
            Reject("BOOTSTRAP_SOURCE_PROTECTED", () => paths.RequireBootstrapSourceRoot(target));
            config["Workspaces:BootstrapSourceRoot"] = target;
            Reject("BOOTSTRAP_SOURCE_PROTECTED", () => paths.RequireBootstrapSourceRoot(target));
            config["Workspaces:BootstrapSourceRoot"] = "";
            Require(TargetFrameworkContractValidator.Validate([], workspace, reader, default).Count == 0,
                "No dependency reads for artifacts not using the reviewed framework");
            if (reference) VerifyFramework(workspace, reader, TestReferenceRoots.Reference());
            Console.WriteLine("PASS native external-source path checks" + (reference ? " and linked-target framework contract checks." : " (no bootstrap or reference pack required)."));
        }
        finally { Directory.Delete(temp, true); }
    }

    private static void VerifyFramework(WorkspaceContext workspace, WorkspaceSourceReader reader, string reference)
    {
        string[] dependencies = ["client/src/framework/gridById/UnavailableOwnerSectionGrid.tsx",
            "client/src/framework/gridById/useRetainedGridView.ts", "client/src/main.tsx", "client/src/app/styles/app-form.css",
            "client/packages/my-bs-controls/package.json", "client/packages/my-bs-controls/src/index.ts",
            "client/packages/my-bs-controls/src/page-framework/index.ts", "client/packages/my-bs-controls/src/page-framework/layout/BsPageColumns.tsx",
            "client/packages/my-bs-controls/src/page-framework/layout/BsPageColumns.css"];
        foreach (var path in dependencies)
        {
            var output = Path.Combine(workspace.RootPath, path);
            Directory.CreateDirectory(Path.GetDirectoryName(output)!);
            File.Copy(Path.Combine(reference, path), output);
        }
        var content = """
            <BsPageColumns layout="grid" responsive="container" pairedLabels><BsPageColumn span={12} pairedLabel>
            <UnavailableOwnerSectionGrid gridId={1005} sectionId="phones" title="Phone" appSectionId={1}
                defaultOpen={true} hasDownloadExports={false} message="Save first" />
            </BsPageColumn></BsPageColumns>
            useRetainedGridView(1005, {}, true);
            """;
        GeneratedFile[] files = [new("R05", "client/src/modules/probe/Probe.tsx", content)];
        IReadOnlyDictionary<string, string?> Validate(GeneratedFile[] input) => TargetFrameworkContractValidator.Validate(input, workspace, reader, default);
        var before = Validate(files);
        Require(before.Count == dependencies.Length, "Every required dependency included in read set");
        var css = Path.Combine(workspace.RootPath, dependencies[^1]);
        var oldCss = File.ReadAllText(css);
        File.WriteAllText(css, oldCss.Replace("12px", "14px"));
        Require(Validate(files)[dependencies[^1]] != before[dependencies[^1]], "Styling-only change allowed with a new hash");
        File.WriteAllText(css, oldCss.Replace("repeat(12,", "repeat(10,"));
        Reject("FRESH_FRAMEWORK_REVISION", () => Validate(files));
        File.WriteAllText(css, oldCss);
        var owner = Path.Combine(workspace.RootPath, dependencies[0]);
        var oldOwner = File.ReadAllText(owner);
        File.WriteAllText(owner, oldOwner.Replace("gridId: number;", "gridId: string;"));
        Reject("FRESH_FRAMEWORK_REVISION", () => Validate(files));
        File.WriteAllText(owner, oldOwner.Replace("gridId: number;", "gridId: number;\n newRequired: number;"));
        Reject("FRESH_FRAMEWORK_REVISION", () => Validate(files));
        File.WriteAllText(owner, oldOwner);
        Reject("FRESH_FRAMEWORK_REVISION", () => Validate([files[0] with { Content = content.Replace("defaultOpen=", "collapsible={false} defaultOpen=") }]));
        File.Delete(owner);
        Reject("FRESH_FRAMEWORK_REVISION", () => Validate(files));
    }

    private static void Require(bool condition, string message) { if (!condition) throw new Exception(message); }
    private static void Reject(string code, Action action)
    {
        try { action(); } catch (WorkspaceException e) when (e.Code == code) { return; }
        throw new Exception("Expected " + code);
    }
}
