using System.Text.Json;
using CodeGenerator.Api.Generation.Models;

namespace CodeGenerator.Api.Generation.Targets;

public sealed class TargetContractProvider
{
    private readonly IReadOnlyDictionary<int, TargetModuleContract[]> _targets;
    public TargetContractProvider(IHostEnvironment environment) : this(environment.ContentRootPath) { }
    public TargetContractProvider(string contentRoot)
    {
        var path = Path.Combine(contentRoot, "Templates", "SmartOffice", "targets-ac01.json");
        var targets = JsonSerializer.Deserialize<TargetModuleContract[]>(File.ReadAllText(path), new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new InvalidOperationException("Target contracts are missing.");
        if (targets.Select(x => x.SchemaExport).Distinct(StringComparer.Ordinal).Count() != targets.Length)
            throw new InvalidOperationException("Duplicate target schema contract.");
        _targets = targets.GroupBy(x => x.TableId).ToDictionary(x => x.Key, x => x.ToArray());
    }

    public string[] ReviewedSources() => _targets.Values.SelectMany(t => t).SelectMany(t => t.AllowedSources)
        // Both additional sources already exist in the pinned BS schema and DropdownOptions policy.
        .Concat(new[] { "Skill", "City" }).Distinct(StringComparer.Ordinal).OrderBy(s => s, StringComparer.Ordinal).ToArray();
    public string[] ReviewedActions() => _targets.Values.SelectMany(t => t).SelectMany(t => t.AllowedActions).Distinct(StringComparer.Ordinal).OrderBy(s => s, StringComparer.Ordinal).ToArray();

    public bool ContainsTable(int tableId) => _targets.ContainsKey(tableId);

    public TargetModuleContract Resolve(int tableId, IEnumerable<int>? boundColumns = null, IEnumerable<string>? virtualFields = null)
    {
        if (!_targets.TryGetValue(tableId, out var targets))
            throw new GenerationException("TARGET_NOT_REVIEWED", $"Table {tableId} does not have a reviewed generation contract.");
        if (targets.Length == 1) return targets[0];
        // Shared tables (Users and UserSecurity): select by exact committed membership,
        // never by an assumed tab name or by the first target in the registry.
        var columns = (boundColumns ?? []).ToHashSet();
        var virtuals = (virtualFields ?? []).ToHashSet(StringComparer.Ordinal);
        var matches = targets.Where(t => t.Region is { } region &&
            columns.SetEquals(region.Guards.Select(g => g.ColumnId)) &&
            virtuals.SetEquals(region.VirtualFields.Select(v => v.FieldName))).ToArray();
        if (matches.Length != 1) throw new GenerationException("TARGET_AMBIGUOUS", "The selected layout does not uniquely match a reviewed form on this shared table. Verify its bound and virtual fields.");
        return matches[0];
    }
}
