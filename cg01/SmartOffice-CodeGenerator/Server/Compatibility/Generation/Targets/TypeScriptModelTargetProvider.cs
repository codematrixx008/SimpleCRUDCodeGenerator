using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;

namespace CodeGenerator.Api.Generation.Targets;

public sealed class TypeScriptModelTargetProvider
{
    private readonly Dictionary<int, TypeScriptModelTargetContract> _targets;

    public TypeScriptModelTargetProvider(IHostEnvironment environment) : this(environment.ContentRootPath) { }

    public TypeScriptModelTargetProvider(string contentRoot)
    {
        var path = Path.Combine(contentRoot, "Templates", "SmartOffice", "typescript-model-targets.json");
        var contracts = JsonSerializer.Deserialize<TypeScriptModelTargetContract[]>(File.ReadAllText(path),
            new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new InvalidOperationException("TypeScript model target contracts missing.");
        _targets = contracts.ToDictionary(t => t.TableId);
        foreach (var target in contracts)
        {
            TypeScriptLiteralSerializer.Identifier(target.ModuleName);
            if (!target.RelativePath.StartsWith("client/src/modules/", StringComparison.Ordinal) ||
                !target.RelativePath.EndsWith("/model/" + target.ModuleName + "Model.ts", StringComparison.Ordinal) ||
                target.RelativePath.Contains('\\') || target.RelativePath.Split('/').Any(p => p is "" or "." or ".."))
                throw new GenerationException("OUTPUT_PATH", "Invalid reviewed TypeScript model path.");
            var fields = target.FormFields.Concat(target.EntityFields).ToArray();
            if (fields.Select(f => f.ColumnId).Distinct().Count() != fields.Length ||
                fields.Select(f => f.FieldName).Distinct(StringComparer.Ordinal).Count() != fields.Length ||
                fields.Any(f => f.FieldName == "rowVersion"))
                throw new GenerationException("MODEL_CONTRACT", "Duplicate or reserved field in model contract.");
            foreach (var field in fields) TypeScriptLiteralSerializer.Identifier(field.FieldName);
        }
    }

    public TypeScriptModelTargetContract Resolve(int tableId) => _targets.TryGetValue(tableId, out var target)
        ? target : throw new GenerationException("MODEL_TARGET_NOT_REVIEWED", "No reviewed model capability is registered for this table.");
}
