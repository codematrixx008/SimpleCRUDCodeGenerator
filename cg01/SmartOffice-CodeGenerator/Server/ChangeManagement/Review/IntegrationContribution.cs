using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Contracts;

namespace CodeGenerator.Api.CodeGeneration.Output;

// Typed, deterministic requirements. These are not a claim that a target host
// has been modified or that registrations are compatible with an unknown host.
internal sealed record ScopedRegistration(string Interface, string Implementation);
internal sealed record ModuleIntegrationContribution(int PageId, string ModuleKey, string EntityKey,
    string ModuleExport, string MenuImportPath, string MenuLabel, string MenuLabelKey, bool ShowInMenu,
    int? MenuSortOrder, string RouteKey, string ApiRoute, string GridKey, int GridId,
    int[] TabIds, ScopedRegistration[] Di, string[] TranslationKeys, string[] RequiredHostPaths,
    string RetainedParserReviewPath, string RetainedPopupReviewRoot);

internal sealed record SectionIntegrationContribution(int DesignPageId, int OwnerPageId, string ModuleKey,
    string ComponentName, int GridId, int? AddEditDesignPageId, SectionDependency[] ExternalDependencies, ReviewedSectionRequirement? ReviewedRuntime = null);
