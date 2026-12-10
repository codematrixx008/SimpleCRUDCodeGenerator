using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Text.Json;
using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Adapted from legacy FormTsxGenerationModel and FormTsxResolver, with no target/registry dependency.
public sealed record FormGeometry(int Row, int Column, int RowSpan, int ColSpan);
public sealed record FormControlPlacement(int LayoutId, int ColumnId, string? Label, FormGeometry Geometry);
public sealed record FormSectionPlacement(int SectionId, int LayoutId, string Name, string Title,
    bool Visible, bool Collapsible, bool DefaultOpen, bool AutoHeight, int Columns, FormGeometry Geometry,
    FormControlPlacement[] Controls, SectionGridPlacement? Related = null, int? ChildTabId = null);
public sealed record FormLayoutMetadata(int CanvasColumns, FormSectionPlacement[] Sections)
{
    internal static FormLayoutMetadata Build(DesignerDocument doc, int rootId, int detailId, ISet<string> notes, IReadOnlyList<SectionGridPlacement>? related = null)
    {
        var settings = doc.AppLayoutProperties.ToDictionary(p => p.LayoutID, p => p.Settings);
        JsonElement? Setting(int id, string key)
        {
            if (!settings.TryGetValue(id, out var config)) return null;
            if (config.ValueKind != JsonValueKind.Object) throw Invalid($"Layout {id}: invalid settings object.");
            return config.TryGetProperty(key, out var value) && value.ValueKind != JsonValueKind.Null ? value : null;
        }
        int Width(int id, string key, int fallback)
        {
            var value = Setting(id, key);
            if (value is null) { notes.Add($"D026 Layout {id}: {key} missing; existing Designer reload fallback {fallback} used. Final Save to persist explicitly."); return fallback; }
            if (value.Value.ValueKind != JsonValueKind.Number || !value.Value.TryGetInt32(out var n)) throw Invalid($"Layout {id}: invalid {key}.");
            return n;
        }
        bool AutoHeight(int id)
        {
            var value = Setting(id, "AutoHeight");
            if (value is null) return false;
            if (value.Value.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) throw Invalid($"Layout {id}: invalid AutoHeight.");
            return value.Value.GetBoolean();
        }
        string? Label(int id)
        {
            var value = Setting(id, "Label");
            if (value is null) return null;
            if (value.Value.ValueKind != JsonValueKind.String) throw Invalid($"Layout {id}: invalid Label.");
            return value.Value.GetString();
        }
        IEnumerable<DesignerLayout> Children(int id) => doc.AppLayoutMappings.Where(p => p.ParentLayoutID == id)
            .OrderBy(p => p.PositionIndex ?? int.MaxValue).ThenBy(p => p.RowNo ?? int.MaxValue)
            .ThenBy(p => p.ColumnNo ?? int.MaxValue).ThenBy(p => p.LayoutID);
        var width = Width(rootId, "LayoutUnits", 8);
        if (width is not (8 or 12)) throw Invalid("Page LayoutUnits must be 8 or 12.");
        var sections = new List<FormSectionPlacement>();
        var names = new HashSet<string>(StringComparer.Ordinal);
        foreach (var row in Children(detailId))
        {
            if (row.LayoutType != "Section" || row.SectionID is not int id) throw Invalid("Expected regular Detail Section.");
            var section = doc.AppSections.Single(s => s.SectionID == id);
            var relatedPlacement = related?.SingleOrDefault(p=>p.LayoutId==row.LayoutID);
            if (relatedPlacement is null && (section.SectionType != "Form" || section.GridID is not null)) throw Invalid("Grid section requires validated reusable definition.");
            if (relatedPlacement is not null && Children(row.LayoutID).Any()) throw Invalid("Grid placement cannot contain form controls.");
            if (string.IsNullOrWhiteSpace(section.SectionName) || string.IsNullOrWhiteSpace(section.SectionTitle) || !names.Add(section.SectionName))
                throw Invalid("Section names must be unique and names/titles nonempty.");
            var innerWidth = Width(row.LayoutID, "SectionColumns", width);
            if (innerWidth is < 1 or > 12) throw Invalid("SectionColumns must be 1–12.");
            var controls = Children(row.LayoutID).Select(c =>
            {
                if (c.LayoutType != "Control" || c.ColumnID is not int columnId || Children(c.LayoutID).Any()) throw Invalid("Only registered leaf controls are supported.");
                return new FormControlPlacement(c.LayoutID, columnId, Label(c.LayoutID), Geometry(c, innerWidth));
            }).ToArray();
            CheckOverlap(controls.Select(c => c.Geometry));
            if (relatedPlacement is null && doc.ToolbarActions.Any(a => a.ChildTabId == doc.AppLayoutMappings.Single(p => p.LayoutID == detailId).TabID && a.SectionId == section.SectionName && a.IsVisible))
                notes.Add($"D027 R05 {section.SectionName}: section toolbar requires reviewed composition; omitted in preview.");
            if (!section.IsVisible) notes.Add($"INFO R05 {section.SectionName}: saved hidden section not rendered.");
            sections.Add(new(id, row.LayoutID, section.SectionName, section.SectionTitle, section.IsVisible, section.IsCollapsible,
                section.DefaultExpanded, AutoHeight(row.LayoutID), innerWidth, Geometry(row, width), controls, relatedPlacement));
        }
        CheckOverlap(sections.Select(s => s.Geometry));
        return new(width, sections.ToArray());
    }

    private static FormGeometry Geometry(DesignerLayout row, int width)
    {
        if (row.RowNo is not int r || row.ColumnNo is not int c || row.RowSpan is not int rs || row.ColSpan is not int cs ||
            r < 1 || r > 1000 || c < 1 || c > width || rs < 1 || rs > 1000 || cs < 1 || cs > width - c + 1 || r + rs > 1001)
            throw Invalid($"Layout {row.LayoutID}: missing or invalid one-based geometry; Final Save explicit placement.");
        return new(r, c, rs, cs);
    }
    private static void CheckOverlap(IEnumerable<FormGeometry> items)
    {
        var occupied = new HashSet<(int Row, int Column)>();
        foreach (var g in items)
            for (var r = g.Row; r < g.Row + g.RowSpan; r++)
                for (var c = g.Column; c < g.Column + g.ColSpan; c++)
                    if (!occupied.Add((r, c))) throw Invalid("Overlapping layout placements.");
    }
    private static InvalidOperationException Invalid(string text) => new("CG_REBUILD_FORM_LAYOUT: " + text);
}
