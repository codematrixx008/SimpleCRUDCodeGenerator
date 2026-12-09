using CodeGenerator.Api.Projects;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

internal static class F04LocalSetupChecks
{
    public static void Run()
    {
        var temporary = Path.Combine(Path.GetTempPath(), "f04-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        try
        {
            var generator = Path.Combine(temporary, "generator");
            var server = Path.Combine(generator, "Server");
            Directory.CreateDirectory(server);
            File.WriteAllText(Path.Combine(generator, "package.json"), "{}");
            File.WriteAllText(Path.Combine(server, "CodeGenerator.Api.csproj"), "<Project />");
            var environment = new TestEnvironment(server);
            var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workspaces:EnableFilesystem"] = "true",
                ["Workspaces:EnableLocalSetup"] = "true",
                ["Workspaces:RegistrationDirectory"] = Path.Combine(server, "App_Data", "workspaces")
            }).Build();
            var (setup, paths, workspaces) = Create();
            Require(setup.Status().GeneratorLocation == generator, "generator repository detected");
            Require(setup.Status().ActiveWorkspace is null, "fresh state has no active workspace");
            var existing = Path.Combine(temporary, "existing");
            Directory.CreateDirectory(Path.Combine(existing, "client", "src"));
            Directory.CreateDirectory(Path.Combine(existing, "server", "ptsOffice.Api"));
            File.WriteAllText(Path.Combine(existing, "client", "package.json"), "{}");
            File.WriteAllText(Path.Combine(existing, "server", "ptsOffice.Api", "ptsOffice.Api.csproj"), "<Project />");
            var request = new LocalWorkspaceRequest("Fresh project", existing, "Existing");
            Reject(() => paths.Root(existing), "WORKSPACE_ROOT_DENIED");
            setup.Validate(request);
            Reject(() => paths.Root(existing), "WORKSPACE_ROOT_DENIED");
            Require(setup.Status().Registered.Count == 0, "validation does not persist permission");
            var saved = setup.Save(request);
            Require(saved.TargetContract == WorkspaceTargetContract.Current && saved.MetadataScope == "DefaultConnection", "internal defaults supplied");
            Require(paths.Root(existing) == existing, "exact root approved");
            Require(!Directory.Exists(Path.Combine(existing, ".codegen")), "registration does not write target files");
            Reject(() => paths.Root(temporary), "WORKSPACE_PROTECTED");
            Reject(() => paths.Root(Path.Combine(existing, "client")), "WORKSPACE_ROOT_DENIED");
            Reject(() => paths.Root(Path.Combine(temporary, "sibling")), "WORKSPACE_ROOT_DENIED");
            Reject(() => paths.Resolve(saved, "../outside.txt"), "SOURCE_PATH");
            Reject(() => setup.Validate(new("Generator", generator, "New")), "WORKSPACE_PROTECTED");
            Reject(() => setup.Validate(new("Generator child", Path.Combine(generator, "new"), "New")), "WORKSPACE_PROTECTED");
            Reject(() => setup.Validate(new("Drive", Path.GetPathRoot(existing)!, "New")), "WORKSPACE_PROTECTED");
            Reject(() => setup.Save(new("Nonempty", existing, "New")), "WORKSPACE_NOT_EMPTY");
            Reject(() => setup.Save(new("Missing", Path.Combine(temporary, "missing"), "Existing")), "WORKSPACE_IDENTITY");
            Require(setup.Status().ActiveWorkspace?.WorkspaceId == saved.WorkspaceId, "failed save does not replace active selection");
            var fresh = Path.Combine(temporary, "new-target");
            var second = setup.Save(new("Second", fresh, "New"));
            Require(second.TargetContract == WorkspaceTargetContract.BaseProject, "New local registration selects the current AR03 BaseProject contract");
            Require(!Directory.Exists(fresh), "New registration does not create files");
            var (restarted, restartedPaths, _) = Create();
            Require(restarted.Status().ActiveWorkspace?.WorkspaceId == second.WorkspaceId, "active workspace restored after backend reconstruction");
            Require(restartedPaths.Root(fresh) == fresh, "approval restored after backend reconstruction");
            Require(restarted.Select(saved.WorkspaceId).WorkspaceId == saved.WorkspaceId, "switch to existing registered workspace");
            Require(Create().Setup.Status().ActiveWorkspace?.WorkspaceId == saved.WorkspaceId, "switch persists");
            Require(restarted.Save(request).WorkspaceId == saved.WorkspaceId, "duplicate registration reuses identity");
            Directory.Move(existing, existing + "-moved");
            Require(restarted.Status().ActiveWorkspace is null && restarted.Status().RestoreError is not null, "missing target reports recoverable error");
            restarted.Select(second.WorkspaceId);
            configuration["Workspaces:EnableLocalSetup"] = "false";
            Reject(() => restarted.Status(), "LOCAL_SETUP_DISABLED");
            Reject(() => restartedPaths.Root(fresh), "WORKSPACE_ROOT_DENIED");
            configuration["Workspaces:EnableLocalSetup"] = "true";
            environment.EnvironmentName = Environments.Production;
            Reject(() => restarted.Status(), "LOCAL_SETUP_DISABLED");
            Console.WriteLine("F04 fresh native checks passed.");

            (LocalWorkspaceSetupService Setup, WorkspacePathValidator Paths, WorkspaceService Workspaces) Create()
            {
                var store = new WorkspaceStore(environment, configuration);
                var validator = new WorkspacePathValidator(configuration, environment, store);
                var service = new WorkspaceService(store, validator, new WorkspaceManifestStore(validator));
                return (new(store, validator, service), validator, service);
            }
        }
        finally { Directory.Delete(temporary, true); }
    }

    private static void Require(bool result, string label)
    {
        if (!result) throw new Exception(label);
        Console.WriteLine("PASS F04: " + label);
    }

    private static void Reject(Action action, string code)
    {
        try { action(); }
        catch (WorkspaceException ex) when (ex.Code == code) { Console.WriteLine("PASS F04: rejected " + code); return; }
        throw new Exception("Expected " + code);
    }

    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "F04.Tests";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
