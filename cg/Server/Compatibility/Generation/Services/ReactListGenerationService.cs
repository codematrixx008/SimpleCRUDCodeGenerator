using CodeGenerator.Api.Generation.Planners;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Services;

public sealed class ReactListGenerationService(ReactListRenderer renderer, ITemplateEngine engine, BaselineSourceReader baseline)
{
    public RenderedArtifact Render(FormSchemaSnapshot snapshot, ReactListGenerationModel model, PlannedArtifact planned, CancellationToken cancellationToken)
    {
        model = model with { PlannedImports = planned.Imports };

        (string Content, string Hash)? original = planned.Artifact.BaselineBacked ? baseline.Read(planned.Artifact.OriginalRelativePath) : null;
        var content = renderer.Render(model, cancellationToken);
        if (!content.Contains("export default function " + model.Target.ModuleName + "List()", StringComparison.Ordinal) ||
            !content.Contains("mode=\"gridId\"", StringComparison.Ordinal) ||
            !content.Contains("gridId={APPLICATION_GRID_IDS." + model.Target.GridKey + "}", StringComparison.Ordinal))
            throw new GenerationException("OUTPUT_STRUCTURE", "Expected List component and GridID binding missing.");
        var diagnostics = new List<GenerationDiagnostic>
        {
            new("RUNTIME_GRID_SCHEMA", "info", $"Grid {model.GridId} loads schema and rows at runtime. No static grid schema is generated."),
            new("LIST_DEPENDENCIES", "info", "Reuses the original List hook, module IDs, top navigation search bridge and page toolbar. Those artifacts are not regenerated."),
            new("NATIVE_VALIDATION_REQUIRED", "warning", "Structural checks only. Compile and test against the actual target application before use.")
        };
        return new("ReactList", planned.Artifact.RelativePath, content, engine.Version, Hash(Encoding.UTF8.GetBytes(content)),
            model.ColumnCount, original?.Content, original?.Hash, Hash(JsonSerializer.SerializeToUtf8Bytes(snapshot)), diagnostics);
    }

    private static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
}
