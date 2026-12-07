using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Registry;

namespace CodeGenerator.Api.Generation.Targets;

public sealed record SqlPhysicalContract(int TableId, string ModuleId, string TableName, int GridId,
    int RowIdColumnId, string TableFileName, string[] Definitions, string GridProcedure, string OptionProcedure, string OptionSource);

/// <summary>Explicit reviewed physical capabilities; never derive DDL from UI control metadata.</summary>
public sealed class SqlPhysicalContractProvider
{
    private readonly Dictionary<int, SqlPhysicalContract> _contracts;
    private readonly string _path;
    private readonly string _reviewedSource;
    public SqlPhysicalContractProvider(IHostEnvironment environment) : this(environment.ContentRootPath) { }
    public SqlPhysicalContractProvider(string contentRoot)
    {
        _path = Path.Combine(contentRoot, "Templates", "SmartOffice", "sql-physical-targets.json");
        _reviewedSource = File.ReadAllText(_path);
        var contracts = JsonSerializer.Deserialize<SqlPhysicalContract[]>(_reviewedSource,
            new JsonSerializerOptions(JsonSerializerDefaults.Web)) ?? [];
        if (contracts.Length == 0 || contracts.Select(c => c.TableId).Distinct().Count() != contracts.Length ||
            contracts.Select(c => c.ModuleId).Distinct(StringComparer.Ordinal).Count() != contracts.Length ||
            contracts.Select(c => c.TableFileName).Distinct(StringComparer.OrdinalIgnoreCase).Count() != contracts.Length)
            throw Invalid();
        foreach (var contract in contracts)
        {
            if (contract.TableId <= 0 || contract.GridId <= 0 || contract.RowIdColumnId <= 0 ||
                new[] { contract.TableName, contract.GridProcedure, contract.OptionProcedure, contract.OptionSource, contract.ModuleId }
                    .Any(value => string.IsNullOrEmpty(value) || !System.Text.RegularExpressions.Regex.IsMatch(value, "^[A-Za-z_][A-Za-z0-9_]*$")) ||
                contract.TableFileName != Path.GetFileName(contract.TableFileName) ||
                !contract.TableFileName.EndsWith("_" + contract.TableName + ".sql", StringComparison.Ordinal) ||
                contract.Definitions is not { Length: > 0 } || contract.Definitions.Any(string.IsNullOrWhiteSpace))
                throw Invalid();
            ArtifactRegistry.ValidatePath("database/Review/Fresh/Tables/" + contract.TableFileName);
        }
        _contracts = contracts.ToDictionary(c => c.TableId);
    }
    public SqlPhysicalContract Resolve(int tableId)
    {
        if (File.ReadAllText(_path) != _reviewedSource)
            throw new GenerationException("STALE_PLAN", "Reviewed physical capabilities changed. Restart before generation.");
        return _contracts.TryGetValue(tableId, out var contract) ? contract : throw Invalid();
    }
    private static GenerationException Invalid() => new("SQL_CONTRACT", "Missing or invalid reviewed physical SQL capability.");
}
