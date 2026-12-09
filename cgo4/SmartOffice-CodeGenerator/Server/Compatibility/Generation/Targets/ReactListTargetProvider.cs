using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;

namespace CodeGenerator.Api.Generation.Targets;

public sealed class ReactListTargetProvider
{
    private readonly Dictionary<int, ReactListTargetContract> _targets;

    public ReactListTargetProvider(IHostEnvironment environment) : this(environment.ContentRootPath) { }

    public ReactListTargetProvider(string contentRoot)
    {
        var path = Path.Combine(contentRoot, "Templates", "SmartOffice", "react-list-targets.json");
        var contracts = JsonSerializer.Deserialize<ReactListTargetContract[]>(File.ReadAllText(path),
            new JsonSerializerOptions(JsonSerializerDefaults.Web)) ?? throw new InvalidOperationException("List targets missing.");
        if (contracts.Length == 0 || contracts.Select(t => t.TableId).Distinct().Count() != contracts.Length ||
            contracts.Select(t => t.ModuleKey).Distinct(StringComparer.Ordinal).Count() != contracts.Length ||
            contracts.Select(t => t.PageId).Distinct().Count() != contracts.Length ||
            contracts.Select(t => t.GridId).Distinct().Count() != contracts.Length ||
            contracts.SelectMany(t => new[] { t.ListTabId, t.DetailTabId }).Distinct().Count() != contracts.Length * 2)
            throw new GenerationException("LIST_TARGET_CONTRACT", "Duplicate registered module, table, page, tab or grid identity.");
        _targets = contracts.ToDictionary(t => t.TableId);
        foreach (var target in contracts)
        {
            foreach (var name in new[] { target.ModuleName, target.ModuleKey, target.GridKey, target.IdsExport, target.DetailKey })
                TypeScriptLiteralSerializer.Identifier(name);
            if (string.IsNullOrWhiteSpace(target.ServerModuleNamespace) || string.IsNullOrWhiteSpace(target.NavigationIcon) ||
                !System.Text.RegularExpressions.Regex.IsMatch(target.ServerModuleNamespace, "^[A-Za-z_][A-Za-z0-9_]*$") ||
                !System.Text.RegularExpressions.Regex.IsMatch(target.NavigationIcon, "^[A-Za-z_][A-Za-z0-9_]*$") ||
                target.RelativePath != $"client/src/modules/{target.ModuleKey}/pages/{target.ModuleName}List.tsx" ||
                target.TemplateStyle is not { SearchColumnId: > 0 } || target.GridId <= 0 || target.RowIdColumnId <= 0 || target.PageId <= 0 || target.ListTabId <= 0 || target.DetailTabId <= 0)
                throw new GenerationException("LIST_TARGET_CONTRACT", "Invalid reviewed list target.");
        }
    }

    public IReadOnlyCollection<ReactListTargetContract> All => _targets.Values;
    public bool ContainsPage(int pageId) => _targets.Values.Any(t => t.PageId == pageId);
    public ReactListTargetContract ResolvePage(int pageId) => _targets.Values.SingleOrDefault(t => t.PageId == pageId)
        ?? throw new GenerationException("MODULE_SCOPE", "Page is not registered for project generation.");
    public ReactListTargetContract ResolveModule(string moduleId) => _targets.Values.SingleOrDefault(t => t.ModuleKey == moduleId)
        ?? throw new GenerationException("MODULE_SCOPE", "Module is not registered for project generation.");

    public ReactListTargetContract Resolve(int tableId) => _targets.TryGetValue(tableId, out var target)
        ? target : throw new GenerationException("LIST_TARGET_NOT_REVIEWED", "No reviewed list capability is registered for this table.");
}
