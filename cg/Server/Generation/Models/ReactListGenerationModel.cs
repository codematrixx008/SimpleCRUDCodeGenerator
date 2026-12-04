using CodeGenerator.Api.Generation.Resolvers;
namespace CodeGenerator.Api.Generation.Models;

public sealed record ReactListTargetContract(int TableId, int PageId, int ListTabId, int DetailTabId,
    int GridId, int RowIdColumnId, string ModuleName, string ModuleKey, string GridKey,
    string IdsExport, string DetailKey, string Title, string RelativePath,
    string ServerModuleNamespace, string NavigationIcon, ModuleTemplateStyle? TemplateStyle = null,
    int? ParentTabId = null);

public sealed record ReactListGenerationModel(ReactListTargetContract Target, int GridId, int ColumnCount, IReadOnlyList<ResolvedImport>? PlannedImports = null);
