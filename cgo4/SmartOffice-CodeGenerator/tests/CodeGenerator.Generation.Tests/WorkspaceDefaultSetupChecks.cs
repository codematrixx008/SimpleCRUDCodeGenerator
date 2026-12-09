using CodeGenerator.Api.Projects;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

// Native filesystem test for WDS-V1; no SQL or original project writes.
internal static class WorkspaceDefaultSetupChecks
{
    internal static void Run()
    {
        var temp = Path.Combine(Path.GetTempPath(), "wds-" + Guid.NewGuid().ToString("N"));
        try
        {
            var (env, cfg, store, paths, setup) = Create(Path.Combine(temp, "package A"));
            var package = Path.Combine(temp, "package A");
            var bootstrap = Path.Combine(package, "BootstrapSource");
            var managed = Path.Combine(package, "Workspaces", "Managed");
            var registration = Path.Combine(package, "WorkspaceState");
            var projects = Path.Combine(package, "Workspaces", "Projects");
            var output = Path.Combine(package, "Workspaces", "GeneratedOutput");
            Require(store.RegistrationDirectory == registration, "blank registration path resolves sibling state");
            Require(setup.Status().DefaultProjectRoot == projects && setup.Status().DefaultOutputRoot == output,
                "status provides actual host paths");
            Require(!Directory.Exists(registration) && !Directory.Exists(managed), "status is read-only");
            Reject("BOOTSTRAP_SOURCE_MISSING", () => paths.RequireBootstrapSourceRoot());
            Directory.CreateDirectory(bootstrap);
            Require(paths.RequireBootstrapSourceRoot() == bootstrap, "default sibling bootstrap found");
            var managedRequest = new LocalWorkspaceRequest("Managed", "", WorkspaceModes.GenerationOnly, "Managed");
            Require(setup.Validate(managedRequest).CanonicalRoot == managed, "managed storage default resolved and prepared");
            Require(Directory.Exists(managed) && Directory.Exists(registration), "managed and private state auto-created");
            Require(!Directory.EnumerateFileSystemEntries(managed).Any() && !Directory.EnumerateFileSystemEntries(registration).Any(), "probe leaves no files");
            var outputPath = Path.Combine(output, "GOW");
            setup.Validate(new("GOW", outputPath, WorkspaceModes.GenerationOnly, "LocalFolder"));
            Require(Directory.Exists(output) && !Directory.Exists(outputPath), "output validation creates only default parent");
            var newPath = Path.Combine(projects, "New");
            setup.Validate(new("New", newPath, "New"));
            Require(Directory.Exists(projects) && !Directory.Exists(newPath), "new validation creates only default parent");
            Require(store.List().Count == 0 && store.ReadActiveId() is null, "validation never registers or activates");
            Reject("WORKSPACE_ROOT_DENIED", () => paths.Root(outputPath));
            Reject("WORKSPACE_PROTECTED", () => setup.Validate(new("Bad", bootstrap, "New")));
            Reject("WORKSPACE_PROTECTED", () => setup.Validate(new("Bad", registration, "New")));
            var customManaged = Path.Combine(package, "Custom managed");
            cfg["Workspaces:GenerationOnlyManagedRoot"] = "../Custom managed";
            Require(setup.Validate(managedRequest).CanonicalRoot == customManaged && Directory.Exists(customManaged), "relative override wins and is created");
            var customPack = Path.Combine(package, "Custom pack");
            Directory.CreateDirectory(customPack);
            cfg["Workspaces:BootstrapSourceRoot"] = customPack;
            Require(paths.RequireBootstrapSourceRoot() == customPack, "absolute override wins");
            Reject("WORKSPACE_PROTECTED", () => setup.Validate(new("Bad", bootstrap, "New")));
            cfg["Workspaces:DefaultOutputRoot"] = "../Custom output";
            var customOutput = Path.Combine(package, "Custom output");
            Require(setup.Status().DefaultOutputRoot == customOutput, "custom output suggestion");
            setup.Validate(new("Custom", Path.Combine(customOutput, "Project"), WorkspaceModes.GenerationOnly, "LocalFolder"));
            Require(Directory.Exists(customOutput), "custom suggested parent created");
            var customState = Path.Combine(package, "Custom state");
            cfg["Workspaces:RegistrationDirectory"] = "../Custom state";
            var overrideStore = new WorkspaceStore(env, cfg);
            Require(overrideStore.RegistrationDirectory == customState, "relative state override on restart");
            overrideStore.EnsureWritable();
            Require(Directory.Exists(customState), "custom state prepared");
            var badState = Path.Combine(package, "StateFile");
            File.WriteAllText(badState, "not a directory");
            cfg["Workspaces:RegistrationDirectory"] = badState;
            Reject("WORKSPACE_STORAGE", () => new WorkspaceStore(env, cfg).EnsureWritable());
            cfg["Workspaces:RegistrationDirectory"] = bootstrap;
            Reject("WORKSPACE_PROTECTED", () => new WorkspaceStore(env, cfg).EnsureWritable());
            env.EnvironmentName = Environments.Production;
            Reject("LOCAL_SETUP_DISABLED", () => setup.Validate(managedRequest));
            var (_, _, movedStore, movedPaths, movedSetup) = Create(Path.Combine(temp, "package B"));
            Require(movedStore.RegistrationDirectory == Path.Combine(temp, "package B", "WorkspaceState"), "relocated package resolves its own state");
            Require(movedSetup.Status().DefaultProjectRoot == Path.Combine(temp, "package B", "Workspaces", "Projects"), "relocated project suggestion");
            Reject("BOOTSTRAP_SOURCE_MISSING", () => movedPaths.RequireBootstrapSourceRoot());
            Require(movedSetup.Validate(managedRequest).CanonicalRoot == Path.Combine(temp, "package B", "Workspaces", "Managed"), "missing bootstrap does not block managed output");
            Console.WriteLine("PASS WDS-V1 native default/override/relocation/storage/security checks.");
        }
        finally { if (Directory.Exists(temp)) Directory.Delete(temp, true); }
    }

    private static (TestEnvironment, IConfigurationRoot, WorkspaceStore, WorkspacePathValidator, LocalWorkspaceSetupService) Create(string package)
    {
        var generator = Path.Combine(package, "SmartOffice-CodeGenerator");
        var server = Path.Combine(generator, "Server");
        Directory.CreateDirectory(server);
        File.WriteAllText(Path.Combine(generator, "package.json"), "{}");
        File.WriteAllText(Path.Combine(server, "CodeGenerator.Api.csproj"), "<Project />");
        var env = new TestEnvironment(server);
        var cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Workspaces:EnableFilesystem"] = "true", ["Workspaces:EnableLocalSetup"] = "true",
            ["Workspaces:RegistrationDirectory"] = "", ["Workspaces:BootstrapSourceRoot"] = " ",
            ["Workspaces:GenerationOnlyManagedRoot"] = ""
        }).Build();
        var store = new WorkspaceStore(env, cfg);
        var paths = new WorkspacePathValidator(cfg, env, store);
        return (env, cfg, store, paths, new(store, paths, new WorkspaceService(store, paths, new WorkspaceManifestStore(paths))));
    }

    private static void Require(bool value, string label)
    {
        if (!value) throw new Exception("WDS: " + label);
        Console.WriteLine("PASS WDS: " + label);
    }

    private static void Reject(string code, Action action)
    {
        try { action(); }
        catch (WorkspaceException ex) when (ex.Code == code) { Console.WriteLine("PASS WDS rejected: " + code); return; }
        throw new Exception("WDS expected " + code);
    }

    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "WDS test";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
