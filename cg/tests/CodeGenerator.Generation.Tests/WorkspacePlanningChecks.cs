using CodeGenerator.Api.Generation.Planners;

internal static class WorkspacePlanningChecks
{
    public static void Run(GenerationPlanner planner, IReadOnlyList<PreparedArtifact> prepared)
    {
        var defaults = new PathOverrides(new(), new());
        var baseline = planner.Build(prepared, "workspace-fixture", defaults);
        var a = new PathOverrides(new(), new() { ["departments.TypeScriptModel"] = "client/src/modules/departments/types/DepartmentModel.ts" });
        var b = new PathOverrides(new(), new() { ["departments.TypeScriptModel"] = "client/src/modules/departments/models/DepartmentModel.ts" });
        var copy = a.Copy();
        a.Artifacts.Clear();
        var first = planner.Build(prepared, "workspace-fixture", copy);
        var second = planner.Build(prepared, "workspace-fixture", b);
        if (first.Fingerprint == second.Fingerprint || first.Fingerprint == baseline.Fingerprint ||
            planner.Build(prepared, "workspace-fixture", defaults).Fingerprint != baseline.Fingerprint ||
            planner.Build(prepared, "workspace-fixture", copy).Fingerprint != first.Fingerprint)
            throw new Exception("Workspace overrides must be isolated and deterministic.");
    }
}
