using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.CodeGeneration.Engine;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

public sealed record PlannedCrudArtifact(string OwnerKind, int OwnerID, string TemplateID, string RelativePath, int[] ContributorPageIDs)
{
    // Identity is independent of the selected Page and of the physical output filename.
    public string ArtifactID => OwnerKind switch
    {
        "Module" when OwnerID > 0 && TemplateCatalog.SharedCrud.Any(t => t.Id == TemplateID) => $"fresh.module.{OwnerID}.{TemplateID}",
        "Page" when OwnerID > 0 && TemplateCatalog.IsPageTemplate(TemplateID) => $"fresh.page.{OwnerID}.{TemplateID}",
        _ => throw new InvalidOperationException("MPM: invalid typed CRUD artifact ownership.")
    };
}

// MPM identity/path planning only. This is NOT a publication plan, does not render template
// content, and cannot grant write/retirement authority. Published membership remains separate.
public sealed record ModuleGenerationPlan(ModuleContract[] Modules, PagePresentation[] Pages,
    PlannedCrudArtifact[] Artifacts, string CommittedMembershipFingerprint)
{
    public static ModuleGenerationPlan Build(IEnumerable<(ModuleContract Module, PagePresentation Page)> input)
    {
        var items = input.OrderBy(x => x.Page.PageID).ToArray();
        if (items.Length == 0) throw new InvalidOperationException("MPM: no pages supplied to plan.");
        if (items.Any(x => x.Page.CrudModuleID != x.Module.Identity.CrudModuleID) ||
            items.Select(x => x.Page.PageID).Distinct().Count() != items.Length ||
            items.Select(x => x.Page.PageKey).Distinct(StringComparer.OrdinalIgnoreCase).Count() != items.Length ||
            items.Select(x => x.Page.GridID).Distinct().Count() != items.Length ||
            items.SelectMany(x => x.Page.TabIDs).Distinct().Count() != items.Sum(x => x.Page.TabIDs.Length))
            throw new InvalidOperationException("MPM: duplicate or incompatible PageID, PageKey, GridID or TabID.");
        var groups = items.GroupBy(x => x.Module.Identity.CrudModuleID).OrderBy(g => g.Key).ToArray();
        if (groups.Any(g => g.Select(x => x.Module.Fingerprint).Distinct(StringComparer.Ordinal).Count() != 1))
            throw new InvalidOperationException("MPM: conflicting module contracts for the same identity.");
        var modules = groups.Select(g => g.First().Module).ToArray();
        if (modules.Select(m => m.Identity.ModuleKey).Distinct(StringComparer.OrdinalIgnoreCase).Count() != modules.Length ||
            modules.Select(m => m.Identity.GeneratedSymbol).Distinct(StringComparer.OrdinalIgnoreCase).Count() != modules.Length)
            throw new InvalidOperationException("MPM: conflicting module key or generated symbol.");
        var artifacts = new List<PlannedCrudArtifact>();
        foreach (var group in groups)
        {
            var m = group.First().Module.Identity;
            var consumers = group.Select(x => x.Page.PageID).ToArray();
            foreach (var template in TemplateCatalog.SharedCrud)
                artifacts.Add(new("Module", group.Key, template.Id, PathFor(template, m, null), consumers));
            foreach (var item in group)
                foreach (var template in TemplateCatalog.ModulePagePresentation)
                    artifacts.Add(new("Page", item.Page.PageID, template.Id, PathFor(template, m, item.Page), [item.Page.PageID]));
        }
        if (artifacts.Select(a => a.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != artifacts.Count ||
            artifacts.Select(a => a.ArtifactID).Distinct(StringComparer.Ordinal).Count() != artifacts.Count)
            throw new InvalidOperationException("MPM: duplicate generated artifact path.");
        var pages = items.Select(x => x.Page).ToArray();
        return new(modules, pages, artifacts.OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray(),
            ModuleContract.Hash(pages.Select(p => new { p.CrudModuleID, p.PageID }).ToArray()));
    }

    private static string PathFor(TemplateDefinition definition, ModuleIdentity module, PagePresentation? page)
    {
        var entity = page is null ? module.GeneratedSymbol : UpperFirst(page.PageKey);
        var key = page is null ? LowerFirst(entity) : LowerFirst(page.PageKey);
        var path = definition.OutputPath;
        return path.Replace("{{ module_key }}", module.ModuleKey, StringComparison.Ordinal)
            .Replace("{{ server_module_namespace }}", UpperFirst(module.ModuleKey), StringComparison.Ordinal)
            .Replace("{{ entity_name }}", entity, StringComparison.Ordinal)
            .Replace("{{ entity_key }}", key, StringComparison.Ordinal);
    }
    private static string UpperFirst(string value) => char.ToUpperInvariant(value[0]) + value[1..];
    private static string LowerFirst(string value) => char.ToLowerInvariant(value[0]) + value[1..];
}
