namespace CodeGenerator.Api.Projects;

/// <summary>Historical resources are optional in the lean distribution. Restored resources still pass their original integrity checks.</summary>
internal static class HistoricalResourceGuard
{
    internal static void RequireFile(string path, string resource)
    {
        WorkspacePathValidator.CheckAncestors(path);
        if (!File.Exists(path))
            throw new WorkspaceException("ARCHIVED_RESOURCE_REQUIRED", resource + " is not installed. Restore its exact reviewed files using docs/ARCHIVED_CAPABILITIES_INDEX.md; no target conversion is performed.", 409);
    }
}
