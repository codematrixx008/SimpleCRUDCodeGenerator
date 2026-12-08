using System.Text.Json;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Repositories;

internal static class DesignerTabAllocationChecks
{
    public static void Run()
    {
        var checks = 0;
        void Require(bool condition, string message)
        {
            if (!condition) throw new Exception(message);
            checks++;
        }
        void Reject(Action action, string message)
        {
            try { action(); }
            catch (MetadataValidationException error) when (error.Message.Contains(message, StringComparison.Ordinal))
            {
                checks++;
                return;
            }
            throw new Exception("Expected allocation rejection: " + message);
        }

        var fresh = Document((-1, [-2, -3], "Page"));
        var occupied = new DesignerTabIdentityAllocator(fresh, [1002, 1100, 1299]);
        Require(occupied.Resolve(-1) == 1300 && occupied.Resolve(-2) == 1301 && occupied.Resolve(-3) == 1302,
            "Any occupied member reserves the complete module block");
        Require(occupied.Resolve(1002) == 1002 && occupied.Resolve((int?)null) is null, "Positive/external/null references preserved");

        var multiple = new DesignerTabIdentityAllocator(Document((-1, [-2, -3], "Page"), (-10, [-11, -12], "Page")), []);
        Require(multiple.Resolve(-1) == 1000 && multiple.Resolve(-10) == 1100, "Same-save modules own independent blocks");
        Require(multiple.Resolve(-3) == 1002 && multiple.Resolve(-11) == 1101, "Children retain their own parent ownership");

        var existing = new DesignerTabIdentityAllocator(Document((1700, [1701, -3], "Page")), [1700, 1701, 1703]);
        Require(existing.Resolve(1700) == 1700 && existing.Resolve(1701) == 1701 && existing.Resolve(-3) == 1702,
            "A new child uses a free slot without renumbering existing tabs");
        var legacy = new DesignerTabIdentityAllocator(Document((1, [2], "Page")), [1, 2]);
        Require(legacy.Resolve(1) == 1 && legacy.Resolve(2) == 2, "Incompatible saved designs are not silently renumbered");
        Reject(() => new DesignerTabIdentityAllocator(Document((1, [2, -3], "Page")), [1, 2]), "saved Parent Tab");
        Reject(() => new DesignerTabIdentityAllocator(Document((1000, [-3], "Page")), Enumerable.Range(1000, 100)), "99 Child Tab IDs");
        Reject(() => new DesignerTabIdentityAllocator(Document((-1, [-2], "Page"), (-10, [-11], "Page")), [], 1099), "complete Parent Tab ID block");
        Reject(() => new DesignerTabIdentityAllocator(Document((2147483600, [-2], "Page")), []), "saved Parent Tab");
        Reject(() => new DesignerTabIdentityAllocator(Document((-1, [1701], "Page")), [1701]), "saved Child Tab");

        var references = new DesignerTabIdentityAllocator(fresh, Enumerable.Range(10, 10).Select(block => block * 100 + 2));
        Require(references.Resolve(-1) == 2000, "Orphan/external OpenTabId or toolbar references also reserve their blocks");
        var popup = new DesignerTabIdentityAllocator(Document((-1, [-2], "Popup")), []);
        Require(popup.Resolve(-1) == 1 && popup.Resolve(-2) == 2, "Non-Page popup allocation remains sequential");
        var oldPopup = new DesignerTabIdentityAllocator(Document((1, [2, -3], "Popup")), [1, 2]);
        Require(oldPopup.Resolve(-3) == 3, "Legacy popup child additions retain existing behavior");
        var mixed = new DesignerTabIdentityAllocator(Document((-1, [-2], "Page"), (-10, [-11], "Component")), []);
        Require(mixed.Resolve(-1) == 1000 && mixed.Resolve(-2) == 1001 && mixed.Resolve(-10) == 1 && mixed.Resolve(-11) == 2,
            "Page and component allocation coexist without sharing a reserved block");
        Reject(() => new DesignerTabIdentityAllocator(Document((-1, [-2], "Popup")), [], 1), "range exhausted");

        var shared = Document((1000, [1001], "Page"), (1100, [1101], "Page"));
        shared = shared with { AppLayoutMappings = [..shared.AppLayoutMappings,
            new(-999, "Tab", -201, null, 1001, null, null, 1, null, null, null, null, "existing-shared-tab")] };
        var sharedAllocation = new DesignerTabIdentityAllocator(shared, [1000, 1001, 1100, 1101]);
        Require(sharedAllocation.Resolve(1001) == 1001, "Existing shared positive placements remain readable without duplicate-key failure");
        var ambiguous = Document((1000, [-2], "Page"), (1100, [1101], "Page"));
        ambiguous = ambiguous with { AppLayoutMappings = [..ambiguous.AppLayoutMappings,
            new(-999, "Tab", -201, null, -2, null, null, 1, null, null, null, null, "ambiguous-new-child")] };
        Reject(() => new DesignerTabIdentityAllocator(ambiguous, [1000, 1100, 1101]), "exactly one Parent Tab");
        Console.WriteLine($"PASS {checks} native Tab allocation checks: block ownership/reservations, preserved IDs, legacy designs, exhaustion and overflow.");
    }

    private static DesignerDocument Document(params (int Parent, int[] Children, string Root)[] modules)
    {
        var pages = new List<DesignerPage>();
        var parents = new List<DesignerTab>();
        var children = new List<DesignerTab>();
        var layouts = new List<DesignerLayout>();
        for (var index = 0; index < modules.Length; index++)
        {
            var module = modules[index];
            var page = -(index + 1);
            var root = -(100 + index * 100);
            pages.Add(new(page, "Module" + index, "Module" + index, "module" + index, null, module.Root == "Page", index, true));
            parents.Add(new(module.Parent, "Parent", "Parent", "Tab", 0, null, null, true, true));
            layouts.Add(new(root, module.Root, null, page, null, null, null, index, null, null, null, null, "root-" + index));
            layouts.Add(new(root - 1, "Tab", root, null, module.Parent, null, null, 0, null, null, null, null, "parent-" + index));
            for (var child = 0; child < module.Children.Length; child++)
            {
                children.Add(new(module.Children[child], "Child" + child, "Child" + child, "Detail", child, null, null, true, true));
                layouts.Add(new(root - 2 - child, "Tab", root - 1, null, module.Children[child], null, null,
                    child, null, null, null, null, $"child-{index}-{child}"));
            }
        }
        using var empty = JsonDocument.Parse("{}");
        return new(3, [], pages.ToArray(), new(parents.ToArray(), children.ToArray()), [], new([]), layouts.ToArray(),
            layouts.Select(layout => new DesignerLayoutProperty(layout.LayoutID, empty.RootElement.Clone())).ToArray(), [], [], [], []);
    }
}
