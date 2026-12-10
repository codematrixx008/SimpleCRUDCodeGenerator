using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Catalog eligibility is deliberately not target ownership or permission to render/apply.
// Those gates are enforced by later orchestration using canonical models and manifest.
public sealed record ProjectDesignScopeEntry(int PageId, string PageKey, int? TableId,
    string? RootKind, string Status, string Reason);

public static class ProjectGenerationScope
{
    public const int MaximumDesigns = 512;

    public static ProjectDesignScopeEntry[] Classify(IReadOnlyList<DesignerCatalogEntry> catalog)
    {
        if (catalog.Count > MaximumDesigns)
            throw new InvalidOperationException("Project design catalog capacity reached.");
        var byId = catalog.ToLookup(p => p.PageID);
        bool IsMain(DesignerCatalogEntry p) => p.IsActive && p.RootLayoutID is > 0 &&
            p.PrimaryTableID is > 0 && p.LayoutType == "Page" && (p.DesignPurpose is null or "" or "Main");
        bool IsComponent(DesignerCatalogEntry p) => p.IsActive && p.RootLayoutID is > 0 &&
            p.PrimaryTableID is > 0 && p.LayoutType == "Component" && p.DesignPurpose == "Custom" &&
            !string.IsNullOrWhiteSpace(p.ComponentName);
        bool IsPopup(DesignerCatalogEntry p) => p.IsActive && p.RootLayoutID is > 0 &&
            p.PrimaryTableID is > 0 && p.LayoutType == "Popup" && p.DesignPurpose == "AddEdit";
        bool HasOwner(DesignerCatalogEntry p) => p.OwningModulePageID is int id && id != p.PageID &&
            byId[id].Count() == 1 && byId[id].Any(o => IsMain(o) && o.PrimaryTableID == p.PrimaryTableID);
        var result = new List<ProjectDesignScopeEntry>();
        foreach (var group in byId.OrderBy(g => g.Key))
        {
            var p = group.First();
            ProjectDesignScopeEntry Entry(string status, string reason) => new(p.PageID, p.PageKey,
                p.PrimaryTableID, p.LayoutType, status, reason);
            if (group.Count() != 1 || p.PageID <= 0) { result.Add(Entry("Blocked", "Ambiguous or invalid saved PageID/root identity.")); continue; }
            if (!p.IsActive) { result.Add(Entry("Excluded", "Inactive design.")); continue; }
            if (p.PrimaryTableID is not > 0 || p.RootLayoutID is not > 0) { result.Add(Entry("Blocked", "Missing registered table or saved root.")); continue; }
            if (IsMain(p)) { result.Add(Entry("Candidate", "Main page; canonical contract and target ownership pending.")); continue; }
            if (IsComponent(p))
            {
                if (!HasOwner(p) || p.AddEditDesignPageID is int form &&
                    (byId[form].Count() != 1 || !byId[form].Any(f => IsPopup(f) && f.PrimaryTableID == p.PrimaryTableID)))
                    result.Add(Entry("Blocked", "Missing or incompatible component owner/AddEdit link."));
                else result.Add(Entry("Candidate", "Registered component; canonical contract and target ownership pending."));
                continue;
            }
            if (IsPopup(p))
            {
                var linked = catalog.Where(c => IsComponent(c) && c.PrimaryTableID == p.PrimaryTableID && c.AddEditDesignPageID == p.PageID).ToArray();
                var valid = linked.Length > 0 ? linked.All(c => byId[c.PageID].Count() == 1 && HasOwner(c)) && linked.Select(c => c.OwningModulePageID).Distinct().Count() == 1
                    : catalog.Count(o => IsMain(o) && o.PrimaryTableID == p.PrimaryTableID && byId[o.PageID].Count() == 1) == 1;
                result.Add(valid ? Entry("Candidate", "AddEdit popup; canonical contract and target ownership pending.") : Entry("Blocked", "No unambiguous compatible popup owner."));
                continue;
            }
            result.Add(Entry("Blocked", "Unsupported active root or design purpose; no canonical renderer."));
        }
        return result.ToArray();
    }
}
