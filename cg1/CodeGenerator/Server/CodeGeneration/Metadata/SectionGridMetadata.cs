using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Models;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Saved identity is distinct from host placement and grid identity. All names and IDs originate in App metadata.
public sealed record SectionGridDefinition(int DesignPageId, string Revision, int OwningModulePageId,
    string ModuleKey, string ComponentName, int TableId, int GridId, int RowIdColumnId, int? AddEditDesignPageId, SectionContextBinding[]? ContextBindings = null, SectionDependency[]? Dependencies = null, string? ExecutionRouteKey = null);
public sealed record SectionGridPlacement(int SectionId, int LayoutId, string Name, string Title,
    SectionGridDefinition Definition, int ParentColumnId, int RelatedColumnId, string ParentWireName, string RelatedWireName,
    string EditorMode, int? OwnerTypeColumnId, string? OwnerTypeWireName, string? EntityTypeCode, bool AllowAdd, bool AllowEdit, bool AllowDelete,
    string ExecutionMode, string? ExecutionRouteKey, int? ParentDisplayColumnId = null);

public sealed record SectionGenerationPlan(SectionGridDefinition Definition, GenerationMetadata OwnerModel, GenerationMetadata? FormModel, string? FormName, SectionPopupPresentation? Popup = null);

public static class SectionGridMetadata
{
    private static InvalidOperationException Invalid(string text) => new("CG_REBUILD_SECTION_GRID: " + text);
    private static JsonElement Settings(DesignerDocument doc, int layoutId) =>
        doc.AppLayoutProperties.SingleOrDefault(p => p.LayoutID == layoutId)?.Settings ?? default;
    private static JsonElement Property(JsonElement value, string key) =>
        value.ValueKind == JsonValueKind.Object && value.TryGetProperty(key, out var property) ? property : default;
    private static int Id(JsonElement value, string key) => OptionalId(value, key) ?? throw Invalid("Missing " + key);
    private static int? OptionalId(JsonElement value, string key)
    {
        var p = Property(value, key);
        if (p.ValueKind is JsonValueKind.Undefined or JsonValueKind.Null) return null;
        if (p.ValueKind != JsonValueKind.Number || !p.TryGetInt32(out var id) || id <= 0) throw Invalid("Invalid committed " + key);
        return id;
    }
    private static string? Text(JsonElement value, string key)
    {
        var p = Property(value, key);
        if (p.ValueKind is JsonValueKind.Undefined or JsonValueKind.Null) return null;
        return p.ValueKind == JsonValueKind.String ? p.GetString() : throw Invalid("Invalid " + key);
    }
    private static bool Flag(JsonElement value, string key) => Property(value,key).ValueKind switch {
        JsonValueKind.True => true, JsonValueKind.False => false, _ => throw Invalid("Invalid " + key)
    };
    private static string Wire(AppColumn c) => string.IsNullOrWhiteSpace(c.FieldName) ? char.ToLowerInvariant(c.ColumnName[0]) + c.ColumnName[1..] : c.FieldName;
    private static string Name(string? name, string pattern) => name is not null && Regex.IsMatch(name, pattern, RegexOptions.CultureInvariant) ? name : throw Invalid("Unsafe component/module name.");
    private static DesignerLayout Root(DesignerDocument doc, int id, string type) => doc.AppLayoutMappings.SingleOrDefault(l => l.PageID == id && l.ParentLayoutID is null && l.LayoutType == type)
        ?? throw Invalid($"Design {id} must be a {type} root.");

    public static int[] DesignReferences(DesignerDocument document)
    {
        var result = new SortedSet<int>();
        foreach (var row in document.AppLayoutProperties)
        {
            var binding = Property(row.Settings, "RelatedGrid");
            foreach (var id in new[] { OptionalId(row.Settings, "OwningModulePageID"), OptionalId(row.Settings, "AddEditDesignPageID"),
                OptionalId(binding, "ComponentDesignPageID"), OptionalId(binding, "ComponentDesignPageID") is null ? OptionalId(binding, "AddEditDesignPageID") : null }.OfType<int>()) result.Add(id);
        }
        return result.ToArray();
    }

    internal static bool LinksForm(DesignerDocument document,int formId) => document.AppLayoutMappings.Any(l=>l.ParentLayoutID is null && l.LayoutType=="Component" && OptionalId(Settings(document,l.LayoutID),"AddEditDesignPageID")==formId && Text(Settings(document,l.LayoutID),"ComponentName") is not null);

    internal static LinkedDesignSnapshot ResolveDesign(AppGenerationSnapshot snapshot, int id)
    {
        if (snapshot.Layout.Document.AppPages.Single().PageID == id) return new(id,snapshot.Layout,snapshot.Table);
        return snapshot.LinkedDesigns?.SingleOrDefault(d => d.PageId == id) ?? throw Invalid($"Missing committed design dependency {id}.");
    }

    public static SectionGridDefinition ReadDefinition(AppGenerationSnapshot snapshot, int designId)
    {
        var target = ResolveDesign(snapshot, designId);
        var doc = target.Layout.Document;
        var page = doc.AppPages.Single(p => p.PageID == designId);
        var root = Root(doc, designId, "Component");
        var settings = Settings(doc, root.LayoutID);
        if (!page.IsActive || page.PrimaryTableID != target.Table.TableId || Text(settings,"DesignPurpose") != "Custom") throw Invalid("Invalid SectionList definition.");
        var component = Name(Text(settings,"ComponentName"), @"\A[A-Z][A-Za-z0-9]{0,127}\z");
        if (Regex.IsMatch(component,@"\A(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])\z",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant)) throw Invalid("Reserved component filename.");
        var ownerId = Id(settings,"OwningModulePageID");
        var owner = ResolveDesign(snapshot,ownerId);
        var ownerPage = owner.Layout.Document.AppPages.Single();
        _ = Root(owner.Layout.Document,ownerId,"Page");
        if (!ownerPage.IsActive || ownerPage.PrimaryTableID != page.PrimaryTableID || ownerId == designId) throw Invalid("Incompatible owning module.");
        var moduleKey = ownerPage.PageKey;
        if (ownerPage.CrudModuleID is int registeredId)
        {
            var identity = (snapshot.CrudModules ?? []).SingleOrDefault(m => m.CrudModuleID == registeredId)
                ?? throw Invalid("Missing explicitly registered owning CRUD Module.");
            moduleKey = ModuleContract.Build(identity, owner.Table, owner.Layout.Columns).Identity.ModuleKey;
        }
        var module = Name(moduleKey,@"\A[A-Za-z][A-Za-z0-9]*\z");
        var child = doc.AppLayoutMappings.SingleOrDefault(l => l.ParentLayoutID == root.LayoutID && l.LayoutType == "Section") ?? throw Invalid("Missing direct grid section.");
        if (doc.AppLayoutMappings.Length != 2) throw Invalid("SectionList must have exactly one direct grid and no controls.");
        var section = doc.AppSections.Single(s => s.SectionID == child.SectionID);
        if (section.SectionType != "Grid" || section.GridID is not int gridId) throw Invalid("SectionList requires a registered grid.");
        var grid = doc.AppGrids.Single(g => g.GridID == gridId);
        if (grid.TableID != target.Table.TableId || grid.RowIdColumnId != target.Table.PrimaryKeyColumnId ||
            !target.Layout.Columns.Any(c => c.ColumnId == grid.RowIdColumnId && c.SqlDataType == "int")) throw Invalid("Grid table/row identity differs from the registered INT primary key.");
        if (grid.SchemaVersion <= 0 || grid.ExecutionMode is not ("Standard" or "Specialized") || (grid.ExecutionMode == "Standard") != string.IsNullOrEmpty(grid.ExecutionRouteKey)) throw Invalid("Unregistered grid execution mode/route.");
        if (grid.ExecutionMode == "Standard" && (!(grid.GridID is >= 1010 and <= 1015 or >= 1042 and <= 1999) || grid.SchemaVersion <= 0)) throw Invalid("SectionList Standard GridID must use the existing registered Standard grid range.");
        var formId = OptionalId(settings,"AddEditDesignPageID");
        if (formId is int f)
        {
            var form = ResolveDesign(snapshot,f);
            var formRoot = Root(form.Layout.Document,f,"Popup");
            var formPage = form.Layout.Document.AppPages.Single();
            if (!formPage.IsActive || formPage.PrimaryTableID != page.PrimaryTableID || Text(Settings(form.Layout.Document,formRoot.LayoutID),"DesignPurpose") != "AddEdit") throw Invalid("Incompatible Add/Edit form.");
        }
        if (!doc.Revisions.TryGetValue(designId.ToString(System.Globalization.CultureInfo.InvariantCulture),out var revision) || string.IsNullOrWhiteSpace(revision)) throw Invalid("Missing committed definition revision.");
        var contexts = SectionContextBinding.Read(settings);
        var dependencies = SectionDependency.Read(settings);
        if(dependencies.Length>0)
        {
            if(grid.ExecutionMode!="Specialized" || !contexts.Any(c=>c.ValueSource=="ParentKey") || formId is null) throw Invalid("Declared section requires named contexts and independent Add/Edit.");
            var factory=SectionDependency.Get(dependencies,"EmptyValues");
            var ownerColumn=target.Layout.Columns.SingleOrDefault(c=>c.TableId==target.Table.TableId && c.ColumnId==factory.OwnerColumnID);
            var typeColumn=target.Layout.Columns.SingleOrDefault(c=>c.TableId==target.Table.TableId && c.ColumnId==factory.OwnerTypeColumnID);
            if(ownerColumn is null || ownerColumn.ColumnId==target.Table.PrimaryKeyColumnId || !SectionOwnerBindingTypes.IsCompatible("int",ownerColumn.SqlDataType,factory.OwnerTypeColumnID is not null,true) || (factory.OwnerTypeColumnID is not null && typeColumn?.SqlDataType!="int") || contexts.Any(c=>c.ValueSource=="ResolvedOwnerTypeId")!=(factory.OwnerTypeColumnID is not null)) throw Invalid("Invalid declared owner columns or context discriminator.");
            return new(designId,revision,ownerId,module,component,target.Table.TableId,gridId,grid.RowIdColumnId,formId,ContextBindings:contexts,Dependencies:dependencies,ExecutionRouteKey:grid.ExecutionRouteKey);
        }
        if (grid.ExecutionMode == "Specialized")
        {
            // Existing numeric owner/context pattern only. The registered name is data, never a route lookup.
            if (contexts.Length != 1 || contexts[0].ValueSource != "ParentKey" || contexts[0].ValueType != "Int32" || !target.Table.IsStandardGridSource)
                throw Invalid($"Design {designId}, grid {gridId}: declare the supported numeric context or complete existing dependency contract before generation.");
        }
        else if (contexts.Length != 0) throw Invalid("Standard grids use the existing fixed criteria contract, not named specialized contexts.");
        return new(designId,revision,ownerId,module,component,target.Table.TableId,gridId,grid.RowIdColumnId,formId,ContextBindings:contexts,ExecutionRouteKey:grid.ExecutionRouteKey);
    }

    public static SectionGridPlacement[] ReadPlacements(AppGenerationSnapshot snapshot)
    {
        var doc = snapshot.Layout.Document;
        var result = new List<SectionGridPlacement>();
        foreach (var property in doc.AppLayoutProperties.OrderBy(p=>p.LayoutID))
        {
            var binding = Property(property.Settings,"RelatedGrid");
            var componentId = OptionalId(binding,"ComponentDesignPageID");
            if (componentId is not int id) continue; // Legacy bindings are intentionally not silently upgraded.
            var definition = ReadDefinition(snapshot,id);
            var design = ResolveDesign(snapshot,id);
            var row = doc.AppLayoutMappings.Single(l => l.LayoutID == property.LayoutID);
            var section = doc.AppSections.Single(s => s.SectionID == row.SectionID);
            if (row.LayoutType != "Section" || section.SectionType != "Grid" || section.GridID != definition.GridId || doc.AppLayoutMappings.Any(l => l.ParentLayoutID == row.LayoutID)) throw Invalid("Host grid placement differs from definition.");
            var grid = doc.AppGrids.Single(g => g.GridID == definition.GridId);
            var canonicalGrid = design.Layout.Document.AppGrids.Single(g => g.GridID == definition.GridId);
            if (grid != canonicalGrid || grid.TableID != definition.TableId) throw Invalid("Inconsistent linked grid metadata.");
            var parentId = Id(binding,"ParentColumnID");
            var relatedId = Id(binding,"RelatedColumnID");
            var parent = snapshot.Layout.Columns.SingleOrDefault(c => c.ColumnId == parentId && c.TableId == snapshot.Table.TableId);
            var related = design.Layout.Columns.SingleOrDefault(c => c.ColumnId == relatedId && c.TableId == definition.TableId);
            if (parentId != snapshot.Table.PrimaryKeyColumnId || parent is null || related is null) throw Invalid("Invalid parent/related field mapping.");
            var displayId = OptionalId(binding,"ParentDisplayColumnID");
            if (displayId is int selectedDisplay)
            {
                var display = snapshot.Layout.Columns.SingleOrDefault(c=>c.TableId==snapshot.Table.TableId && c.ColumnId==selectedDisplay);
                if (definition.Dependencies is not {Length:>0} || display is null || display.DataType!="text" ||
                    display.SqlDataType?.ToLowerInvariant() is not ("char" or "nchar" or "varchar" or "nvarchar") ||
                    display.SqlIsRowVersion==true || display.ControlType is "MCB" or "MSL")
                    throw Invalid("Parent display field requires a registered scalar text column and a declared SectionList owner contract.");
            }
            var mode = Text(binding,"EditorMode") ?? "popup";
            if (mode is not ("popup" or "inline" or "inline-outside")) throw Invalid("Unsupported editor mode.");
            var add = Flag(binding,"AllowAdd"); var edit = Flag(binding,"AllowEdit"); var delete = Flag(binding,"AllowDelete");
            if ((add || edit) && definition.AddEditDesignPageId is null) throw Invalid("Select an Add/Edit design in the reusable component.");
            if (!Flag(binding,"RequireSavedParent") || !Flag(binding,"RefreshAfterSave") || !Flag(binding,"RefreshAfterDelete")) throw Invalid("Existing saved-parent/refresh contract is required.");
            var type = Property(binding,"OwnerTypeBinding");
            var typeId = OptionalId(type,"RelatedColumnID"); var code = Text(type,"EntityTypeCode");
            if (type.ValueKind != JsonValueKind.Undefined && (typeId is null || typeId == relatedId || string.IsNullOrWhiteSpace(code) || code != code.Trim() || code.Length > 30 || !design.Layout.Columns.Any(c=>c.ColumnId==typeId && c.TableId==definition.TableId && c.SqlDataType=="int"))) throw Invalid("Invalid entity owner type binding.");
            if (!SectionOwnerBindingTypes.IsCompatible(parent.SqlDataType, related.SqlDataType, typeId is not null, grid.ExecutionMode == "Specialized")) throw Invalid("Unsupported owner storage type combination.");
            if (grid.ExecutionMode == "Standard" && (!doc.AppGridColumns.Any(c=>c.GridID==grid.GridID && c.ColumnID==relatedId) || typeId is int ownerType && !doc.AppGridColumns.Any(c=>c.GridID==grid.GridID && c.ColumnID==ownerType))) throw Invalid("Register owner filter columns in the GridId result set.");
            if (grid.ExecutionMode == "Specialized" && definition.Dependencies is not {Length:>0} && (typeId is not null || related.SqlDataType != "int")) throw Invalid("Declared numeric context requires an INT direct owner field.");
            if(definition.Dependencies is {Length:>0} deps)
            {
                var factory=SectionDependency.Get(deps,"EmptyValues");
                if(factory.OwnerColumnID!=relatedId || factory.OwnerTypeColumnID!=typeId) throw Invalid("Declared owner column mismatch.");
            }
            result.Add(new(section.SectionID,row.LayoutID,section.SectionName,section.SectionTitle,definition,parentId,relatedId,Wire(parent!),Wire(related!),mode,typeId,typeId is int typeField ? Wire(design.Layout.Columns.Single(c=>c.ColumnId==typeField)) : null,code,add,edit,delete,grid.ExecutionMode!,grid.ExecutionRouteKey,displayId));
        }
        var names = result.Select(x=>x.Definition).DistinctBy(x=>x.DesignPageId).GroupBy(x=>x.ModuleKey+"/"+x.ComponentName,StringComparer.OrdinalIgnoreCase);
        if (names.Any(g=>g.Count()>1)) throw Invalid("Duplicate component output path.");
        return result.ToArray();
    }
    internal static string FormName(string key)
    {
        var words = Regex.Matches(key,"[A-Za-z0-9]+").Select(m=>m.Value).ToArray();
        var name = string.Concat(words.Select(w=>char.ToUpperInvariant(w[0])+w[1..]));
        if (!name.EndsWith("SectionCrudForm",StringComparison.Ordinal)) name += "SectionCrudForm";
        return Name(name,@"\A[A-Z][A-Za-z0-9]{0,127}\z");
    }
    internal static void ValidateStandardOwnerFields(SectionGridPlacement placement, GenerationMetadata owner, GenerationMetadata? form)
    {
        foreach (var id in new int?[]{placement.RelatedColumnId,placement.OwnerTypeColumnId}.OfType<int>())
        {
            var field=owner.Fields.SingleOrDefault(f=>f.ColumnId==id);
            if (field is null || field.SqlDataType!="int" || ((placement.AllowAdd || placement.AllowEdit) && !field.FormCandidate) ||
                placement.AllowAdd && owner.SharedWritePolicy is { } createPolicy && !createPolicy.CreateColumnIds.Contains(id))
                throw Invalid("Owner field must be available in the existing child CRUD contract.");
        }
        if ((placement.AllowAdd || placement.AllowEdit) && form is null) throw Invalid("Add/Edit form required.");
        if (placement.AllowAdd && form is not null)
        {
            var ownerIds = new int?[]{placement.RelatedColumnId,placement.OwnerTypeColumnId};
            var missing = owner.Fields.Where(f=>(owner.SharedWritePolicy is { } policy ? policy.RequiredInsertColumnIds.Contains(f.ColumnId) :
                f.FormCandidate && f.SqlIsNullable==false && f.SqlDefaultExpression is null) && !ownerIds.Contains(f.ColumnId) && !form.Fields.Any(x=>x.ColumnId==f.ColumnId && x.FormCandidate));
            if (missing.Any()) throw Invalid("Add/Edit design is missing required create fields: "+string.Join(", ",missing.Select(f=>f.WireName)));
        }
    }
}
