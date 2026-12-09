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

public sealed class ReactDetailGenerationService(ReactDetailRenderer renderer, ITemplateEngine engine, BaselineSourceReader baseline)
{
    public RenderedArtifact Render(FormSchemaSnapshot snapshot, ReactDetailGenerationModel model, PlannedArtifact planned, CancellationToken cancellationToken)
    {
        model = model with { PlannedImports = planned.Imports };

        (string Content, string Hash)? original = planned.Artifact.BaselineBacked ? baseline.Read(planned.Artifact.OriginalRelativePath) : null;
        var content = renderer.Render(model, cancellationToken);
        if (!content.Contains("export default function " + model.ModuleName + "Detail()", StringComparison.Ordinal) ||
            !content.Contains("<BsFormProvider", StringComparison.Ordinal) ||
            !content.Contains("binding={" + model.BindingName + "}", StringComparison.Ordinal) ||
            !content.Contains("commit={session.commit}", StringComparison.Ordinal))
            throw new GenerationException("OUTPUT_STRUCTURE", "Expected Detail component or session binding is missing.");
        var diagnostics = new List<GenerationDiagnostic>
        {
            new("DETAIL_DEPENDENCIES", "info", model.Standard
                ? "Uses the generated module-specific binding with existing common BS form/session wrappers; backend and shared registration acceptance remain pending."
                : "Reuses the existing Detail hook, entity model, Form Schema and Form TSX. Hooks, API and save logic are not regenerated."),
            new("NATIVE_VALIDATION_REQUIRED", "warning", "Structural checks only. Compile and test against the actual target application before use.")
        };
        return new("ReactDetail", planned.Artifact.RelativePath, content, engine.Version, Hash(Encoding.UTF8.GetBytes(content)),
            model.FieldCount, original?.Content, original?.Hash, Hash(JsonSerializer.SerializeToUtf8Bytes(snapshot)), diagnostics);
    }

    private static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
}
