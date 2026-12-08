using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Generation.Resolvers;

public sealed record DesignLayoutScope(DesignerPage Design, DesignerLayout Root, DesignerLayout[] Sections,
    IReadOnlyDictionary<int, DesignerLayout[]> Controls);

/// <summary>Resolve a saved root or an explicit detail-tab subtree. No FormID dependency.</summary>
public static class DesignLayoutScopeResolver
{
    public static DesignLayoutScope Resolve(DesignerDocument document, DesignGenerationRequest request)
    {
        if (request.PageId <= 0 || request.LayoutId <= 0 || string.IsNullOrWhiteSpace(request.ExpectedRevision))
            throw Invalid("A committed design and layout are required.");
        if (!document.Revisions.TryGetValue(request.PageId.ToString(), out var revision) || revision != request.ExpectedRevision)
            throw new GenerationException("STALE_REVISION", "Reload the saved design before generation.");
        var design = document.AppPages.SingleOrDefault(page => page.PageID == request.PageId) ?? throw Invalid("Unknown design.");
        var root = document.AppLayoutMappings.SingleOrDefault(row => row.PageID == design.PageID && row.ParentLayoutID is null)
            ?? throw Invalid("Missing root layout.");
        var selected = document.AppLayoutMappings.SingleOrDefault(row => row.LayoutID == request.LayoutId)
            ?? throw Invalid("Unknown layout scope.");
        if (selected.LayoutID != root.LayoutID)
        {
            var parent = document.AppLayoutMappings.SingleOrDefault(row => row.LayoutID == selected.ParentLayoutID);
            if (selected.LayoutType != "Tab" || !document.AppTabs.ChildTabs.Any(tab => tab.TabID == selected.TabID && tab.TabType == "Detail") ||
                parent?.ParentLayoutID != root.LayoutID || parent.LayoutType != "Tab" ||
                !document.AppTabs.Tabs.Any(tab => tab.TabID == parent.TabID))
                throw Invalid("Choose a root with direct sections or an owned Detail tab.");
        }
        if (root.LayoutType == "Page" && selected.LayoutID == root.LayoutID)
            throw Invalid("A Page requires an owned Detail tab under an explicit Parent Tab.");
        DesignerLayout[] Children(int id) => document.AppLayoutMappings.Where(row => row.ParentLayoutID == id)
            .OrderBy(row => row.PositionIndex).ThenBy(row => row.LayoutID).ToArray();
        var sections = Children(selected.LayoutID);
        if (sections.Length == 0 || sections.Any(row => row.LayoutType != "Section"))
            throw Invalid("This scope does not contain direct form sections.");
        var controls = sections.ToDictionary(section => section.LayoutID, section => Children(section.LayoutID));
        if (controls.Values.SelectMany(rows => rows).Any(row => row.LayoutType is not ("Control" or "CustomControl")))
            throw Invalid("Unexpected section child.");
        return new(design, root, sections, controls);
    }
    private static GenerationException Invalid(string message) => new("INVALID_LAYOUT", message);
}
