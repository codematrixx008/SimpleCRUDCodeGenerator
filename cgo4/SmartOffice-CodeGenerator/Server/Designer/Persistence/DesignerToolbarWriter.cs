using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.Repositories;

/// <summary>Persists toolbar actions using stable runtime section keys, never numeric section IDs.</summary>
internal static class DesignerToolbarWriter
{
    // Matches the standard target application action catalogue. Existing unknown actions are retained.
    private static readonly HashSet<int> StandardActions = [1, 2, 3, 8, 9, 10, 11, 12, 14, 15, 16, 17, 101, 102, 103, 104, 105, 106, 107];

    private static IEnumerable<(int ChildTabId, string SectionId)> ManagedScopes(DesignerDocument document)
    {
        foreach (var tab in document.AppTabs.ChildTabs)
            yield return (tab.TabID, string.Empty);

        var layouts = document.AppLayoutMappings.ToDictionary(row => row.LayoutID);
        var sections = document.AppSections.ToDictionary(row => row.SectionID);
        foreach (var placement in document.AppLayoutMappings.Where(row => row.SectionID.HasValue))
        {
            var parentId = placement.ParentLayoutID;
            while (parentId is int id && layouts.TryGetValue(id, out var parent))
            {
                if (parent.TabID is int tabId)
                {
                    yield return (tabId, sections[placement.SectionID!.Value].SectionName);
                    break;
                }
                parentId = parent.ParentLayoutID;
            }
        }
    }

    public static async Task WriteAsync(DesignerWriteContext db, DesignerDocument document,
        IReadOnlyList<DesignerDocument> previous)
    {
        var scopes = ManagedScopes(document).Concat(previous.SelectMany(ManagedScopes)).Distinct().ToArray();
        var managed = scopes.ToHashSet();
        var previousActions = previous.SelectMany(item => item.ToolbarActions).ToHashSet();
        if (document.ToolbarActions.Any(action => !managed.Contains((action.ChildTabId, action.SectionId)) && !previousActions.Contains(action)))
            throw new MetadataValidationException("Toolbar actions must refer to an owned child tab or section.");

        if (document.ToolbarActions.Any(action => !StandardActions.Contains(action.ActionId) &&
            !previousActions.Any(old => old.ChildTabId == action.ChildTabId && old.SectionId == action.SectionId && old.ActionId == action.ActionId)))
            throw new MetadataValidationException("Unknown toolbar action identifier.");

        foreach (var (childTabId, sectionId) in scopes)
        {
            var actions = document.ToolbarActions.Where(row => row.ChildTabId == childTabId && row.SectionId == sectionId).ToArray();
            var scope = new { ChildTabId = childTabId, SectionId = sectionId, Actions = actions.Select(row => row.ActionId).ToArray() };
            await db.ExecuteAsync("""
                DELETE FROM dbo.ToolbarActions
                WHERE ChildTabId = @ChildTabId AND SectionId = @SectionId AND ActionId NOT IN @Actions;
                """, scope);
            // Move existing orders out of the way before reordering; retain action identities.
            await db.ExecuteAsync("""
                UPDATE dbo.ToolbarActions SET ActionOrder = -ActionOrder - 1
                WHERE ChildTabId = @ChildTabId AND SectionId = @SectionId;
                """, scope);
            foreach (var action in actions)
            {
                await db.ExecuteAsync("""
                    IF EXISTS (SELECT 1 FROM dbo.ToolbarActions WHERE ChildTabId = @ChildTabId AND SectionId = @SectionId AND ActionId = @ActionId)
                        UPDATE dbo.ToolbarActions SET ActionOrder = @ActionOrder, IsVisible = @IsVisible
                        WHERE ChildTabId = @ChildTabId AND SectionId = @SectionId AND ActionId = @ActionId;
                    ELSE
                        INSERT dbo.ToolbarActions (ChildTabId, SectionId, ActionId, ActionOrder, IsVisible)
                        VALUES (@ChildTabId, @SectionId, @ActionId, @ActionOrder, @IsVisible);
                    """, action);
            }
        }
    }
}
