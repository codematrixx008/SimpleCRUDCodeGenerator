namespace CodeGenerator.Api.Projects;

/// <summary>Deployment limits may be lowered; readers retain the format's fixed upper bounds.</summary>
public sealed record WorkspaceCapacityLimits(int Artifacts = 4000, int Operations = 4096,
    long PlanBytes = 128_000_000, long SnapshotBytes = 256_000_000, int Previews = 16, long PreviewBytes = 128_000_000)
{
    public static WorkspaceCapacityLimits Read(IConfiguration configuration)
    {
        var limits = configuration.GetSection("Workspaces:Capacity").Get<WorkspaceCapacityLimits>() ?? new();
        if (limits.Artifacts is < 1 or > WorkspaceCapacity.MaximumArtifacts ||
            limits.Operations is < 3 or > WorkspaceCapacity.MaximumOperations ||
            limits.PlanBytes is < 1 or > WorkspaceCapacity.MaximumPlanBytes ||
            limits.SnapshotBytes is < 1 or > WorkspaceCapacity.MaximumSnapshotBytes || limits.Previews is < 1 or > 16 || limits.PreviewBytes is < 1 or > WorkspaceCapacity.MaximumPlanBytes)
            throw new InvalidOperationException("Workspaces:Capacity must be positive and within the supported format limits.");
        return limits;
    }

    public void Validate(int count, long bytes, bool artifacts = false)
    {
        if (count < 0 || bytes < 0 || count > (artifacts ? Artifacts : Operations) || bytes > PlanBytes)
            throw new WorkspaceException("WORKSPACE_CAPACITY", "Plan exceeds configured capacity; no source writes occurred.");
    }
}

public static class WorkspaceCapacity
{
    public const int MaximumStateBytes = 8_000_000;
    public const int MaximumOperations = 4096;
    public const int MaximumArtifacts = 4000;
    public const long MaximumPlanBytes = 128_000_000;
    public const long MaximumSnapshotBytes = 256_000_000;

    public static void Validate(int count, long bytes) => new WorkspaceCapacityLimits().Validate(count, bytes);
}
