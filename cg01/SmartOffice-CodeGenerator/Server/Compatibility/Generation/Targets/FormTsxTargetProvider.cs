using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;

namespace CodeGenerator.Api.Generation.Targets;

public sealed class FormTsxTargetProvider
{
    private readonly Dictionary<string, FormTsxTargetContract> _targets;
    public FormTsxTargetProvider(IHostEnvironment environment) : this(environment.ContentRootPath) { }
    public FormTsxTargetProvider(string contentRoot)
    {
        var path = Path.Combine(contentRoot, "Templates", "SmartOffice", "form-tsx-targets.json");
        var contracts = JsonSerializer.Deserialize<FormTsxTargetContract[]>(File.ReadAllText(path), new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new InvalidOperationException("Form TSX target contracts missing.");
        _targets = contracts.ToDictionary(t => t.SchemaExport, StringComparer.Ordinal);
        foreach (var target in contracts)
        {
            TypeScriptLiteralSerializer.Identifier(target.ComponentName);
            TypeScriptLiteralSerializer.Identifier(target.SchemaExport);
            if (!target.RelativePath.StartsWith("client/src/modules/", StringComparison.Ordinal) ||
                !target.RelativePath.EndsWith("/form/" + target.ComponentName + ".tsx", StringComparison.Ordinal) ||
                target.RelativePath.Contains('\\') || target.RelativePath.Split('/').Any(p => p is "" or "." or ".."))
                throw new GenerationException("OUTPUT_PATH", "Invalid reviewed Form TSX path.");
        }
    }
    public FormTsxTargetContract Resolve(string schemaExport) => _targets.TryGetValue(schemaExport, out var target)
        ? target : throw new GenerationException("FORM_TSX_TARGET_NOT_REVIEWED", "This form contains a specialized or authored contract that is not yet approved for complete Form TSX generation.");
}
