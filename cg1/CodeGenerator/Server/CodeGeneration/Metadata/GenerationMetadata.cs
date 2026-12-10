using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
namespace CodeGenerator.Api.CodeGeneration.Metadata;

// One normalized, in-memory model for all standard CRUD templates.
// The saved layout and App metadata stay in the app-only snapshot contract.
public sealed record GenerationField(int ColumnId, string PropertyName, string WireName,
    string DataType, string CSharpType, string TypeScriptType, bool FormCandidate, bool? UiRequired, int? Length, int? Precision,
    string? SqlDataType, bool? SqlIsNullable, bool? SqlIsIdentity, string? SqlDefaultExpression,
    bool? SqlIsComputed, string? SqlComputedExpression, bool? SqlIsRowVersion, int? SqlScale, int? FormOrder, IReadOnlyDictionary<string, object>? FormSchema,
    bool VisibleFormControl, bool FormReadOnly, bool FormDisabled, string? ValueAdapterKey = null, ColumnWritePolicy? WritePolicy = null, StaticStringArrayMetadata? StringArray = null, ExactNumberMetadata? ExactNumber = null, string? AuditRole = null)
{
    // Persisted scalar presentation is derived from registered control type/read-only metadata.
    public bool IsPersistedPresentation => FormSchema?.GetValueOrDefault("ControlType") is "ROV" ||
        (FormReadOnly && FormSchema?.GetValueOrDefault("ControlType") is ("DAT" or "TIM" or "DTM"));
    public string RequestPropertyName => StringArray?.LogicalPropertyName ?? PropertyName;
    public string RequestCSharpType => StringArray is null ? CSharpType : "string[]";
}

// Ordinary Page presentation binds to a durable module without inheriting its navigation identity.
public sealed record PageModuleBinding(int CrudModuleId, string DataEntityName, string RouteKey,
    ModuleWritePolicy Policy, bool CanCreate)
{
    public string DataEntityKey => char.ToLowerInvariant(DataEntityName[0]) + DataEntityName[1..];
}

public sealed record AdditionalDetailTab(int TabId, string Name, string Title, bool Visible);

public sealed record GenerationMetadata(int PageId, string Revision, int TableId, int PrimaryKeyColumnId, string EntityName,
    string ModuleKey, string ServerModuleNamespace, int ParentTabId, int ListTabId, int DetailTabId,
    int GridId, string PageTitle, string PageLabelKey, int[] SearchColumnIds, GenerationField[] Fields, string[] ReviewNotes, FormLayoutMetadata FormLayout, bool ShowInMenu = true, int? MenuSortOrder = null, string? SoftDeleteColumnName = null, SectionGridPlacement[]? RelatedSections = null, SectionGenerationPlan[]? SectionPlans = null, bool IndependentOnly = false, bool IndependentFormOnly = false, string? ParentTabTitle = null, AdditionalDetailTab[]? AdditionalDetailTabs = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] string? SqlTableName = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] ModuleWritePolicy? SharedWritePolicy = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] PageModuleBinding? PageModule = null)
{
    public string EntityKey => char.ToLowerInvariant(EntityName[0]) + EntityName[1..];
    public string GridKey => EntityKey + "List";
    [System.Text.Json.Serialization.JsonIgnore]
    public int[] AllTabIds => new[] { ParentTabId, ListTabId, DetailTabId }.Concat((AdditionalDetailTabs ?? []).Select(t=>t.TabId)).ToArray();
}
