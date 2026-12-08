using CodeGenerator.Api.Generation.Planners;

namespace CodeGenerator.Api.Projects;

public static class WorkspaceTargetContract
{
    public const string Current = "SmartOffice-Employee-20261130-BSYNC-V1";
    public const string Legacy = "SmartOffice-Employee-20261125";
    public const string Previous = "SmartOffice-Employee-20261127-SQL2019";
    // Source-copy initialization is reviewed independently of the business templates.
    public const string HrmsBase = "SmartOffice-HRMS-20261201-PendingCutover";
    public const string Ac01 = Ac01Baseline.Contract;
    public const string BaseProject = BaseProjectProvider.Contract;
    // Read legacy portable identities without rewriting their contract or transaction history.
    public const string LegacyAr02 = "SmartOffice-HRMS-AR02-20261202";
    public static bool IsSupported(string? value) => value is Current or Previous or Legacy or HrmsBase or Ac01 or BaseProject or LegacyAr02;
    public static bool IsHrmsBase(string? value) => value is HrmsBase or Ac01 or BaseProject or LegacyAr02;
    public static bool IsBaseProject(string? value) => value is BaseProject or LegacyAr02;
    public static bool IsAc01(string? value) => value == Ac01;
}

public static class WorkspaceModes
{
    public const string GenerationOnly = "GenerationOnly";
    public static bool IsOutput(WorkspaceContext workspace) => workspace.Mode == GenerationOnly;
}

public sealed record WorkspaceRegistration(string Name, string RootPath, string Mode,
    string TargetContract = WorkspaceTargetContract.Current, string MetadataScope = "DefaultConnection", string? OutputStorage = null);
public sealed record WorkspaceContext(string WorkspaceId, int Revision, string Name, string RootPath,
    string Mode, string TargetContract, string MetadataScope, PathOverrides Overrides,
    string? ProjectId = null, string Readiness = "Registered", string? ProjectName = null, bool LocalApproval = false, string? OutputStorage = null)
{
    public string EffectiveProjectId => ProjectId ?? WorkspaceId;
}
public sealed record WorkspaceValidation(string CanonicalRoot, string MetadataScope, string Notice);
public sealed record WorkspaceRegistryRequest(int ExpectedRevision, string ExpectedFingerprint, string[] ArtifactIds);
public sealed class WorkspaceException(string code, string detail, int status = 422) : Exception(detail)
{
    public string Code { get; } = code;
    public int Status { get; } = status;
}
