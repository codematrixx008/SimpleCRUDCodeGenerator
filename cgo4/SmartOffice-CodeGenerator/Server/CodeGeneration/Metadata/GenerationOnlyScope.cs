using System.Security.Cryptography;
using System.Text.Json;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

public sealed record GenerationOnlyIntent(string Scope = "WorkspaceChanges", int[]? IncludePageIds = null, int[]? SelectedPageIds = null, bool IncludeSql = true, int[]? RetirePageIds = null);
public sealed record GenerationOnlyRoot(int PageId, string PageKey, string[] Reasons);
public sealed record GenerationOnlyPlan(string MetadataFingerprint, GenerationOnlyRoot[] Roots, int[] RetirementReviewPageIds, int[] BlockedPageIds, ProjectDesignScopeEntry[] Catalog);

public static class GenerationOnlyScope
{
    public static SortedDictionary<int, string> Fingerprints(ProjectGenerationSnapshot snapshot) => new(
        snapshot.Roots.ToDictionary(p => p.Key, p => ProjectGenerationSnapshot.DesignFingerprint(p.Value)));

    public static GenerationOnlyPlan Plan(ProjectGenerationSnapshot snapshot, IReadOnlyDictionary<int, string> baseline,
        IReadOnlyCollection<int> tracked, GenerationOnlyIntent intent)
    {
        if (intent.Scope is not ("WorkspaceChanges" or "AllEligible" or "IncludedOnly")) throw new InvalidOperationException("Unsupported generation-only scope.");
        var fingerprints = Fingerprints(snapshot);
        var explicitIds = intent.IncludePageIds ?? [];
        if (explicitIds.Length > ProjectGenerationScope.MaximumDesigns || explicitIds.Any(id => !fingerprints.ContainsKey(id)))
            throw new InvalidOperationException("Include only eligible committed saved designs.");
        var reasons = new SortedDictionary<int, SortedSet<string>>();
        void Add(int id, string reason)
        {
            if (!reasons.TryGetValue(id, out var list)) reasons[id] = list = new(StringComparer.Ordinal);
            list.Add(reason);
        }
        var changed = fingerprints.Where(p => !baseline.TryGetValue(p.Key, out var old) || old != p.Value).Select(p => p.Key).ToArray();
        var focused = intent.Scope == "IncludedOnly";
        if (!focused)
        {
            foreach (var id in changed) Add(id, baseline.ContainsKey(id) ? "ObservedMetadataChange" : "NewEligibleDesign");
            foreach (var id in tracked.Where(fingerprints.ContainsKey)) Add(id, "PreviouslyPublished");
        }
        foreach (var id in explicitIds) Add(id, "ExplicitInclude");
        if (intent.Scope == "AllEligible") foreach (var id in fingerprints.Keys) Add(id, "AllEligible");
        var edges = ProjectGenerationDependencies.Build(snapshot);
        static int? PageId(string vertex) => vertex.StartsWith("page:", StringComparison.Ordinal) && int.TryParse(vertex.AsSpan(5), out var id) ? id : null;
        // Reverse impact is limited to observed changes (not every prerequisite or explicit include).
        // Table read dependencies are not write authorization. Traverse explicit page relationships only.
        var pageEdges = edges.Where(e => PageId(e.From) is not null && PageId(e.To) is not null).ToArray();
        var impactSeeds = focused ? changed.Intersect(explicitIds) : changed.AsEnumerable();
        foreach (var id in ProjectGenerationDependencies.Closure(pageEdges, impactSeeds.Select(ProjectGenerationDependencies.Page), reverse: true).Select(PageId).OfType<int>())
            if (!reasons.ContainsKey(id)) Add(id, "ImpactedConsumer");
        foreach (var id in ProjectGenerationDependencies.Closure(pageEdges, reasons.Keys.Select(ProjectGenerationDependencies.Page).ToArray()).Select(PageId).OfType<int>())
            if (!reasons.ContainsKey(id)) Add(id, "RequiredDesign");
        var referenceOnly = snapshot.Scope.Where(s => s.Status == "ReferenceOnly").Select(s => s.PageId).ToHashSet();
        var blocked = reasons.Keys.Where(id => !fingerprints.ContainsKey(id) && !referenceOnly.Contains(id)).Concat(snapshot.Scope.Where(s => s.Status == "Blocked" && !focused && (intent.Scope == "AllEligible" || tracked.Contains(s.PageId) || baseline.ContainsKey(s.PageId))).Select(s => s.PageId)).Distinct().Order().ToArray();
        var retired = tracked.Concat(baseline.Keys).Where(id => !fingerprints.ContainsKey(id)).Distinct().Order().ToArray();
        var approvedRetirement = intent.RetirePageIds ?? [];
        if (approvedRetirement.Length > ProjectGenerationScope.MaximumDesigns || approvedRetirement.Distinct().Count() != approvedRetirement.Length || approvedRetirement.Any(id => !retired.Contains(id)))
            throw new InvalidOperationException("Review retirement only for removed or ineligible saved designs.");
        blocked = blocked.Where(id => !approvedRetirement.Contains(id)).ToArray();
        if (intent.SelectedPageIds is { } selection)
        {
            if (selection.Length == 0 && approvedRetirement.Length == 0 || selection.Length > ProjectGenerationScope.MaximumDesigns || selection.Distinct().Count() != selection.Length || selection.Any(id => !fingerprints.ContainsKey(id)))
                throw new InvalidOperationException("Select eligible saved designs for publication review.");
            if (focused && selection.Any(id => !reasons.ContainsKey(id))) throw new InvalidOperationException("Select only designs within the focused review scope.");
            var impacted = ProjectGenerationDependencies.Closure(pageEdges, selection.Intersect(changed).Select(ProjectGenerationDependencies.Page), reverse:true);
            var closure = ProjectGenerationDependencies.Closure(pageEdges, selection.Select(ProjectGenerationDependencies.Page).Concat(impacted)).Select(PageId).OfType<int>().ToHashSet();
            foreach (var id in closure) Add(id, selection.Contains(id) ? "SelectedForReview" : "RequiredDesign");
            reasons = new(reasons.Where(p => closure.Contains(p.Key)).ToDictionary(p => p.Key, p => p.Value));
            blocked = blocked.Where(closure.Contains).ToArray();
        }
        return new(snapshot.MetadataFingerprint(), reasons.Where(p => fingerprints.ContainsKey(p.Key)).Select(p => new GenerationOnlyRoot(p.Key,
            snapshot.Scope.Single(s => s.PageId == p.Key).PageKey, p.Value.ToArray())).ToArray(), retired, blocked, snapshot.Scope);
    }
}
