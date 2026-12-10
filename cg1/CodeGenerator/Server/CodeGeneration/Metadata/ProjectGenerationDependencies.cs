using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Page/table identity spaces are deliberately distinct. A registered table is a
// read dependency, not an implicit authorization to generate its owning module.
public sealed record ProjectDependencyEdge(string From, string To, string Kind);

public static class ProjectGenerationDependencies
{
    public static string Page(int id) => $"page:{id}";
    public static string Table(int id) => $"table:{id}";

    public static ProjectDependencyEdge[] Build(ProjectGenerationSnapshot snapshot)
    {
        var edges = new HashSet<ProjectDependencyEdge>();
        var documents = snapshot.Roots.Values.SelectMany(root =>
            (root.LinkedDesigns ?? []).Concat(root.CommittedModuleMembers ?? []).Append(new LinkedDesignSnapshot(root.Layout.Document.AppPages.Single().PageID, root.Layout, root.Table)))
            .GroupBy(d => d.PageId).Select(g => g.First()).OrderBy(d => d.PageId).ToArray();
        foreach (var design in documents)
        {
            var from = Page(design.PageId);
            edges.Add(new(from, Table(design.Table.TableId), "RegisteredTable"));
            foreach (var reference in SectionGridMetadata.DesignReferences(design.Layout.Document))
                if (reference != design.PageId) edges.Add(new(from, Page(reference), "DesignReference"));
            foreach (var grid in design.Layout.Document.AppGridSources)
                edges.Add(new(from, Table(grid.TableID), "GridSource"));
            foreach (var column in design.Layout.Columns.Where(FormSchemaMetadata.SupportsValidationSettings))
            {
                var policy = WritePolicyMetadata.Read(column);
                if (policy?.Parent is { } parent) edges.Add(new(from, Table(parent.TableId), "WriteParent"));
                if (policy?.Reference is { } reference) edges.Add(new(from, Table(reference.TableId), "WriteReference"));
            }
        }
        // Shared artifacts require all committed members. Keep these edges distinct
        // from related component references; the star is bidirectional and linear.
        foreach (var group in documents.Where(d => d.Layout.Document.AppPages.Single().CrudModuleID.HasValue)
            .GroupBy(d => d.Layout.Document.AppPages.Single().CrudModuleID!.Value))
        {
            var members = group.Select(d => d.PageId).Distinct().OrderBy(id => id).ToArray();
            foreach (var member in members.Skip(1))
            {
                edges.Add(new(Page(members[0]), Page(member), "SharedCrudModule"));
                edges.Add(new(Page(member), Page(members[0]), "SharedCrudModule"));
            }
        }
        // Root popup ownership is resolved by the same reader as the single-page engine.
        // Record only direct form links or the one owning Main used by the canonical projection.
        foreach (var pair in snapshot.Roots)
        {
            if (!pair.Value.Layout.Document.AppLayoutMappings.Any(l => l.ParentLayoutID is null && l.LayoutType == "Popup")) continue;
            var links = pair.Value.LinkedDesigns ?? [];
            var components = links.Where(d => SectionGridMetadata.LinksForm(d.Layout.Document, pair.Key)).ToArray();
            if (components.Length > 0)
                foreach (var component in components) edges.Add(new(Page(pair.Key), Page(component.PageId), "PopupOwnerComponent"));
            else
            {
                var owners = links.Where(d => d.Table.TableId == pair.Value.Table.TableId && d.Layout.Document.AppLayoutMappings.Any(l => l.ParentLayoutID is null && l.LayoutType == "Page")).ToArray();
                if (owners.Length == 1) edges.Add(new(Page(pair.Key), Page(owners[0].PageId), "PopupOwner"));
            }
        }
        return edges.OrderBy(e => e.From, StringComparer.Ordinal).ThenBy(e => e.To, StringComparer.Ordinal).ThenBy(e => e.Kind, StringComparer.Ordinal).ToArray();
    }

    // Traversal returns impact candidates only, not write approval. Direction is
    // explicit: callers can find dependencies or reverse consumers independently.
    public static string[] Closure(IEnumerable<ProjectDependencyEdge> edges, IEnumerable<string> seeds, bool reverse = false)
    {
        var adjacency = edges.ToLookup(e => reverse ? e.To : e.From, e => reverse ? e.From : e.To, StringComparer.Ordinal);
        var visited = new SortedSet<string>(StringComparer.Ordinal);
        var pending = new Queue<string>(seeds.Distinct(StringComparer.Ordinal));
        while (pending.TryDequeue(out var vertex))
        {
            if (!visited.Add(vertex)) continue;
            foreach (var next in adjacency[vertex]) if (!visited.Contains(next)) pending.Enqueue(next);
        }
        return visited.ToArray();
    }
}
