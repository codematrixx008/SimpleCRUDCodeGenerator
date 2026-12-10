using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Designer.Metadata;

namespace CodeGenerator.Api.CodeGeneration.Engine;

public sealed record ProjectScopeSummary(string Revision, ProjectDesignScopeEntry[] Designs, int Pages, int Modules, int Components, int Popups);

// All roots share one serializable capture. Render privately; a failure leaves the last completed run intact.
public sealed class ProjectCodeGenerator(ModuleCodeGenerator engine, PrivateOutputWriter writer)
{
    public static ProjectScopeSummary Summarize(ProjectGenerationSnapshot snapshot)
    {
        var pages = snapshot.Roots.Values.Where(IsMain).ToArray();
        return new(snapshot.MetadataFingerprint(), snapshot.Scope, pages.Length,
            pages.Where(p => p.Layout.Document.AppPages.Single().CrudModuleID.HasValue).Select(p => p.Layout.Document.AppPages.Single().CrudModuleID!.Value).Distinct().Count() + pages.Count(p => !p.Layout.Document.AppPages.Single().CrudModuleID.HasValue),
            snapshot.Scope.Count(x => x.Status == "Candidate" && x.RootKind == "Component"), snapshot.Scope.Count(x => x.Status == "Candidate" && x.RootKind == "Popup"));
    }
    private static bool IsMain(AppGenerationSnapshot s) => s.Layout.Document.AppLayoutMappings.Any(x => x.ParentLayoutID is null && x.LayoutType == "Page");

    public async Task<CoreGenerationResult> GenerateAsync(ProjectGenerationSnapshot snapshot, string expectedRevision, CancellationToken ct)
    {
        var summary = Summarize(snapshot);
        if (!string.Equals(summary.Revision, expectedRevision, StringComparison.Ordinal))
            throw new InvalidOperationException("Committed project metadata changed. Reopen Generate Project to refresh the scope.");
        var blocked = snapshot.Scope.Where(s => s.Status == "Blocked").ToArray();
        if (blocked.Length > 0) throw new InvalidOperationException("Blocked designs: " + string.Join("; ", blocked.Take(12).Select(s => $"{s.PageKey}: {s.Reason}")));
        if (snapshot.Roots.Count == 0) throw new InvalidOperationException("No eligible saved designs. Final Save a design first.");
        var allowed = snapshot.Scope.Where(s => s.Status is "Candidate" or "ReferenceOnly").Select(s => ProjectGenerationDependencies.Page(s.PageId)).ToHashSet(StringComparer.Ordinal);
        var edges = ProjectGenerationDependencies.Build(snapshot);
        if (edges.Any(e => e.To.StartsWith("page:", StringComparison.Ordinal) && !allowed.Contains(e.To)))
            throw new InvalidOperationException("Project has an inactive or missing design dependency.");
        var files = new List<GeneratedFile>(); var notes = new List<string>();
        var main = snapshot.Roots.Where(p => IsMain(p.Value)).ToArray();
        foreach (var group in main.Where(p => p.Value.Layout.Document.AppPages.Single().CrudModuleID.HasValue)
            .GroupBy(p => p.Value.Layout.Document.AppPages.Single().CrudModuleID!.Value).OrderBy(g => g.Key))
        {
            ct.ThrowIfCancellationRequested();
            var rendered = await engine.RenderOrdinaryModuleAsync(group.First().Value, group.Key, ct, includeRelated: true);
            if (!rendered.Plan.Pages.Select(p => p.PageID).Order().SequenceEqual(group.Select(p => p.Key).Order()) ||
                rendered.Files.Count(f => f.TemplateId.StartsWith("B", StringComparison.Ordinal) || f.TemplateId.StartsWith("R", StringComparison.Ordinal)) != 15 + 8 * group.Count())
                throw new InvalidOperationException("Incomplete registered module membership or standard file inventory.");
            var planFingerprint = ModuleContract.Hash(rendered.Plan);
            foreach (var member in group)
            {
                var shared = GenerationMetadataBuilder.BuildSharedBackend(member.Value, group.Key);
                var memberPlan = ModuleCodeGenerator.ReadModulePlan(member.Value, group.Key, shared.Revision);
                if (ModuleContract.Hash(memberPlan) != planFingerprint) throw new InvalidOperationException("Inconsistent module membership in project capture.");
            }
            files.AddRange(rendered.Files); notes.AddRange(rendered.Notes);
        }
        foreach (var pair in snapshot.Roots.Where(p => !IsMain(p.Value) || !p.Value.Layout.Document.AppPages.Single().CrudModuleID.HasValue))
        {
            ct.ThrowIfCancellationRequested();
            var model = ModuleCodeGenerator.WithRepositoryNotes(GenerationMetadataBuilder.BuildProjectDesign(pair.Value, pair.Key));
            var rendered = await engine.RenderProjectDesignAsync(model, ct);
            if (!model.IndependentOnly && rendered.Count(f => f.TemplateId.StartsWith("B", StringComparison.Ordinal) || f.TemplateId.StartsWith("R", StringComparison.Ordinal)) != 23)
                throw new InvalidOperationException("Unexpected Standard CRUD artifact inventory.");
            files.AddRange(rendered.Select(f => f.RegisteredOwnership is not null ? f : f with { OwnerDesignPageId = pair.Key, RegisteredOwnership = RegisteredArtifactOwnership.Create("LegacyPage", pair.Key, [pair.Key]) }));
            notes.AddRange(model.ReviewNotes);
        }
        // Canonical identity plus byte equality, never filename-only deduplication.
        var combined = RegisteredArtifactSet.Merge(files);
        var componentIds = combined.Where(f => f.RegisteredOwnership?.Kind == "Component").Select(f => f.RegisteredOwnership!.OwnerId).ToHashSet();
        if (snapshot.Scope.Any(s => s.Status == "Candidate" && (s.RootKind is "Component" or "Popup") && !componentIds.Contains(s.PageId)))
            throw new InvalidOperationException("A saved independent design did not render its required source artifacts.");
        notes.AddRange(snapshot.Scope.Where(s => s.Status == "ReferenceOnly").Select(s => $"External authored dependency {s.PageKey}: {s.Reason} Host verification required."));
        var review = notes.Distinct().ToArray();
        return await writer.WriteAsync(0, summary.Revision, "project", combined, review,
            review.Select(note => note.StartsWith("External authored dependency", StringComparison.Ordinal) ? "EXTERNAL_HOST_VERIFICATION_REQUIRED" : GenerationReviewPolicy.BlockingCode(note)).OfType<string>().Distinct().ToArray(), ct, snapshot.Roots.Keys.ToArray());
    }
}
