using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

// Conservative coherent groups: linked design/registered-table contracts and actual
// shared-file contributors join only related changes, never all non-SQL project files.
public sealed record ProjectChangeGroup(string GroupId, int[] PageIds, string[] ChangeIds);

internal static class ProjectChangeSelection
{
    internal sealed record Result(WorkspaceChange[] Changes, ProjectChangeGroup[] Groups, GenerationDiagnostic[] Diagnostics);

    internal static Result Build(IReadOnlyList<WorkspaceChange> changes, IReadOnlyList<ModelPreviewChange> files,
        ProjectDependencyEdge[] graph, ProjectPreviewIssue[] issues, bool outputOnly = false)
    {
        var parents = new Dictionary<string, string>(StringComparer.Ordinal);
        string Root(string vertex)
        {
            if (!parents.ContainsKey(vertex)) parents[vertex] = vertex;
            var current = vertex;
            while (parents[current] != current) current = parents[current];
            while (parents[vertex] != vertex) { var next = parents[vertex]; parents[vertex] = current; vertex = next; }
            return current;
        }
        void Join(string a, string b)
        {
            var x = Root(a); var y = Root(b);
            if (x == y) return;
            if (string.CompareOrdinal(x, y) < 0) parents[y] = x; else parents[x] = y;
        }
        foreach (var edge in graph.Where(e => !outputOnly || e.From.StartsWith("page:",StringComparison.Ordinal) && e.To.StartsWith("page:",StringComparison.Ordinal))) Join(edge.From, edge.To);
        var byChange = files.Where(f => f.ChangeId is not null).ToDictionary(f => f.ChangeId!, StringComparer.Ordinal);
        var vertices = new Dictionary<string, string>(StringComparer.Ordinal);
        var diagnostics = new List<GenerationDiagnostic>();
        static bool Actionable(WorkspaceChange c) => c.Status is not ("Unchanged" or "PreserveDeveloperChange");
        static int? Owner(WorkspaceChange c)
        {
            var segments = c.ArtifactId.Split('.');
            return segments.Length >= 4 && segments[0] == "fresh" && (segments[1] is "page" or "design") &&
                int.TryParse(segments[2], out var id) && id > 0 ? id : null;
        }
        // Rename may synthesize consumer rewrites outside current metadata edges. Keep
        // the complete retirement/replacement/rewritten consumers together.
        var rename = changes.Where(c => c.Operation == "Retire" ||
            byChange.GetValueOrDefault(c.ChangeId)?.ContributorPageIds is null && c.Operation == "Write" &&
            byChange.GetValueOrDefault(c.ChangeId)?.OwnerDesignPageId is not null).Where(Actionable).ToArray();
        if (!outputOnly && rename.Any(c => c.Operation == "Retire"))
        {
            var renameOwners = rename.Select(Owner).OfType<int>().Distinct().ToArray();
            foreach (var id in renameOwners.Skip(1)) Join(ProjectGenerationDependencies.Page(renameOwners[0]), ProjectGenerationDependencies.Page(id));
        }
        foreach (var change in changes.Where(Actionable))
        {
            var vertex = "change:" + change.ChangeId;
            vertices.Add(change.ChangeId, vertex);
            Root(vertex);
            if (FreshWorkspacePolicy.IsSql(change.RelativePath)) continue; // optional review-only copy
            var contributors = (byChange.GetValueOrDefault(change.ChangeId)?.ContributorPageIds ?? [])
                .Concat(Owner(change) is int owner ? new[] { owner } : Array.Empty<int>()).Distinct().ToArray();
            if (contributors.Length == 0)
                diagnostics.Add(new("PROJECT_PROVENANCE", "error", "Missing contributor identity for " + change.RelativePath));
            foreach (var page in contributors) Join(vertex, ProjectGenerationDependencies.Page(page));
        }
        var pageRoots = parents.Keys.Where(v => v.StartsWith("page:", StringComparison.Ordinal)).ToArray()
            .Select(v => (Vertex: v, Root: Root(v))).ToLookup(v => v.Root, v => int.Parse(v.Vertex[5..], System.Globalization.CultureInfo.InvariantCulture), StringComparer.Ordinal);
        var groups = vertices.GroupBy(p => Root(p.Value), p => p.Key, StringComparer.Ordinal)
            .Select(g => new ProjectChangeGroup("group:" + g.Order(StringComparer.Ordinal).First(), pageRoots[g.Key].Distinct().Order().ToArray(), g.Order(StringComparer.Ordinal).ToArray()))
            .OrderBy(g => g.GroupId, StringComparer.Ordinal).ToArray();
        var groupByChange = groups.SelectMany(g => g.ChangeIds.Select(id => (id, g))).ToDictionary(x => x.id, x => x.g, StringComparer.Ordinal);
        var updated = changes.Select(c =>
        {
            if (!groupByChange.TryGetValue(c.ChangeId, out var group)) return c with { RequiredChangeIds = [] };
            // Star topology is linear-sized; server checks every selected member's
            // prerequisites, so selecting any member necessarily selects the full group.
            var required = c.ChangeId == group.ChangeIds[0] ? group.ChangeIds.Skip(1).ToArray() : new[] { group.ChangeIds[0] };
            return c with { GroupId = group.GroupId, RequiredChangeIds = required };
        }).ToArray();
        foreach (var issue in issues)
        {
            if (issue.PageId is null) { diagnostics.Add(new(issue.Code, "error", issue.Message)); continue; }
            var affected = groups.Where(g => g.PageIds.Contains(issue.PageId.Value)).ToArray();
            if (affected.Length == 0) diagnostics.Add(new(issue.Code, "warning", $"Page {issue.PageId} excluded/blocked: {issue.Message}"));
            else foreach (var group in affected) diagnostics.Add(new(issue.Code, "error", $"Page {issue.PageId}: {issue.Message}", group.GroupId));
        }
        return new(updated, groups, diagnostics.ToArray());
    }
}
