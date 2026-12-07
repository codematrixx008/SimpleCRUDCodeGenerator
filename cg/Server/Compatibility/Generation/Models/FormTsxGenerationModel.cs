using CodeGenerator.Api.Generation.Resolvers;
namespace CodeGenerator.Api.Generation.Models;

public sealed record FormTsxTargetContract(string SchemaExport, string RelativePath, string ComponentName,
    string SectionName, string TitleKey, string Title, int SectionId, int LayoutId, bool SupportsDisabled = false);
public sealed record FormGeometry(int Row, int Column, int RowSpan, int ColSpan);
public sealed record FormControlPlacement(string FieldName, string Component, FormGeometry Geometry, bool Writable = true, IReadOnlyList<FormRadioOption>? RadioOptions = null, string? Label = null, string? LabelKey = null, bool Vertical = false);
public sealed record FormRadioOption(TsValue Value, string Label, string? LabelKey, bool Disabled);
public sealed record FormSectionPlacement(int SectionId, int LayoutId, string Name, string Title, string TitleKey,
    bool UseBaselineIdentity, bool Collapsible, bool DefaultOpen, bool AutoHeight, int Columns, FormGeometry Geometry,
    IReadOnlyList<FormControlPlacement> Controls);
public sealed record FormTsxGenerationModel(FormTsxTargetContract Target, string SchemaImport, int CanvasColumns,
    IReadOnlyList<FormSectionPlacement> Sections, IReadOnlyList<ResolvedImport>? PlannedImports = null, bool Standard = false);
public sealed record FormTsxTemplateModel(string Imports, string SchemaImport, string SchemaExport,
    string ComponentName, string ComponentParameters, string LayoutOpen, string LayoutClose, IReadOnlyList<FormTsxSectionTemplateModel> Sections, string Styles = "");
public sealed record FormTsxSectionTemplateModel(string WrapperOpen, string WrapperClose, string SectionProps,
    IReadOnlyList<string> Controls);
