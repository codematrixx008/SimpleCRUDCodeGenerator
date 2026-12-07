using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.Repositories;

/// <summary>
/// Resolves new Page tabs into the existing HRMS parent/child ID blocks.
/// Existing positive identities are never changed. Non-Page designs retain sequential IDs.
/// </summary>
internal sealed class DesignerTabIdentityAllocator
{
    private const int BlockSize = 100;
    private const int FirstParentId = 1000;
    private readonly Dictionary<int, int> _ids = [];

    public DesignerTabIdentityAllocator(DesignerDocument document, IEnumerable<int> existing,
        int maximum = int.MaxValue)
    {
        var tabs = document.AppTabs.Tabs.Concat(document.AppTabs.ChildTabs).ToArray();
        var used = existing.Concat(tabs.Select(tab => tab.TabID)).Where(id => id > 0).ToHashSet();
        // Any existing ID/reference reserves its entire block for that module.
        var occupiedBlocks = used.Where(id => id >= FirstParentId).Select(BlockFor).ToHashSet();
        var pageRoots = document.AppLayoutMappings.Where(layout => layout.LayoutType == "Page")
            .Select(layout => layout.LayoutID).ToHashSet();
        var pageParents = document.AppLayoutMappings.Where(layout => layout.LayoutType == "Tab" &&
            layout.TabID.HasValue && layout.ParentLayoutID.HasValue && pageRoots.Contains(layout.ParentLayoutID.Value))
            .ToArray();
        var parentByLayout = pageParents.ToDictionary(layout => layout.LayoutID);
        var pageParentIds = pageParents.Select(layout => layout.TabID!.Value).ToHashSet();

        long nextBlock = FirstParentId;
        foreach (var parent in document.AppTabs.Tabs.Where(tab => tab.TabID < 0 && pageParentIds.Contains(tab.TabID)))
        {
            // A legacy saved page may own flat positive Child Tabs but no Parent Tab.
            // CheckOwnershipAsync already proved those positive IDs belong to this save scope.
            // Reuse their single reserved HRMS block, rather than moving saved child identities.
            var parentLayouts = pageParents.Where(p => p.TabID == parent.TabID).Select(p => p.LayoutID).ToHashSet();
            var legacyChildren = document.AppLayoutMappings.Where(p => p.LayoutType == "Tab" && p.TabID > 0 &&
                p.ParentLayoutID.HasValue && parentLayouts.Contains(p.ParentLayoutID.Value) &&
                document.AppTabs.ChildTabs.Any(t => t.TabID == p.TabID)).Select(p => p.TabID!.Value).Distinct().ToArray();
            if (legacyChildren.Length > 0)
            {
                var blocks = legacyChildren.Select(BlockFor).Distinct().ToArray();
                if (blocks.Length != 1 || blocks[0] < FirstParentId || (long)blocks[0] + BlockSize - 1 > maximum ||
                    used.Contains(blocks[0]) || legacyChildren.Any(id => !IsChildOf(id, blocks[0])))
                    throw new MetadataValidationException("Saved Child Tabs cannot be adopted into an occupied or incompatible Parent Tab block.");
                _ids.Add(parent.TabID, blocks[0]);
                used.Add(blocks[0]);
                occupiedBlocks.Add(blocks[0]);
                continue;
            }
            while (nextBlock + BlockSize - 1 <= maximum && occupiedBlocks.Contains((int)nextBlock))
                nextBlock += BlockSize;
            if (nextBlock + BlockSize - 1 > maximum)
                throw new MetadataValidationException("No complete Parent Tab ID block is available.");
            _ids.Add(parent.TabID, (int)nextBlock);
            used.Add((int)nextBlock);
            occupiedBlocks.Add((int)nextBlock);
        }

        var placements = document.AppLayoutMappings.Where(layout => layout.LayoutType == "Tab" && layout.TabID.HasValue)
            .ToLookup(layout => layout.TabID!.Value);
        foreach (var child in document.AppTabs.ChildTabs)
        {
            var owners = placements[child.TabID].Where(placement => placement.ParentLayoutID.HasValue &&
                    parentByLayout.ContainsKey(placement.ParentLayoutID.Value))
                .Select(placement => parentByLayout[placement.ParentLayoutID!.Value])
                .DistinctBy(parent => parent.TabID).ToArray();
            if (owners.Length == 0) continue;
            if (child.TabID > 0)
            {
                if (owners.Any(parent => parent.TabID < 0 && !IsChildOf(child.TabID, Resolve(parent.TabID.Value))))
                    throw new MetadataValidationException("A saved Child Tab cannot move into a new Parent Tab ID block without changing its identity.");
                continue;
            }
            if (owners.Length != 1)
                throw new MetadataValidationException("A new Child Tab must belong to exactly one Parent Tab ID block.");
            var parentId = Resolve(owners[0].TabID!.Value);
            if (parentId < FirstParentId || parentId % BlockSize != 0 || (long)parentId + BlockSize - 1 > maximum)
                throw new MetadataValidationException("Cannot allocate a new Child Tab: the saved Parent Tab does not own a valid HRMS 100-ID block. Existing IDs were not changed.");
            var next = parentId + 1;
            while (next - (long)parentId < BlockSize && used.Contains(next)) next++;
            if (next - (long)parentId >= BlockSize)
                throw new MetadataValidationException("The Parent Tab's 99 Child Tab IDs are exhausted.");
            _ids.Add(child.TabID, next);
            used.Add(next);
        }

        // Preserve component/popup allocation while leaving all module blocks reserved.
        long sequential = 1;
        foreach (var tab in tabs.Where(tab => tab.TabID < 0 && !_ids.ContainsKey(tab.TabID)))
        {
            while (sequential <= maximum)
            {
                if (sequential >= FirstParentId && occupiedBlocks.Contains(BlockFor((int)sequential)))
                {
                    sequential = (long)BlockFor((int)sequential) + BlockSize;
                    continue;
                }
                if (!used.Contains((int)sequential)) break;
                sequential++;
            }
            if (sequential > maximum) throw new MetadataValidationException("Metadata Tab ID range exhausted.");
            _ids.Add(tab.TabID, (int)sequential);
            used.Add((int)sequential);
        }
    }

    private static int BlockFor(int id) => id / BlockSize * BlockSize;
    private static bool IsChildOf(int child, int parent) => child > parent && child - (long)parent < BlockSize;

    public int Resolve(int id) => id > 0 ? id : _ids[id];
    public int? Resolve(int? id) => id.HasValue ? Resolve(id.Value) : null;
}
