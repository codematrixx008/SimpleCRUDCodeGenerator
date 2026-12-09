using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using CodeGenerator.Api.Projects;

// Explicit test-only paths. No implicit dependency on a bundled BaseProject.
internal static class TestReferenceRoots
{
    private static string Require(string name)
    {
        var value = Environment.GetEnvironmentVariable(name);
        if (string.IsNullOrWhiteSpace(value) || !Path.IsPathFullyQualified(value) || !Directory.Exists(value))
            throw new InvalidOperationException(name + ": supply an absolute existing external test directory.");
        return Path.GetFullPath(value);
    }
    internal static string Reference() => Require("SMARTOFFICE_REFERENCE_ROOT");
    internal static string Bootstrap() => Require("SMARTOFFICE_BOOTSTRAP_ROOT");
    internal static WorkspacePathValidator BootstrapPaths(IHostEnvironment env, string source) => new(
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Workspaces:BootstrapSourceRoot"] = source }).Build(), env);
}
