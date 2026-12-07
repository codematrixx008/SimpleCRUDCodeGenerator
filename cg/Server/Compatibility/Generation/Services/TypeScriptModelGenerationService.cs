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

public sealed class TypeScriptModelGenerationService(TypeScriptModelRenderer renderer, ITemplateEngine engine, BaselineSourceReader baseline)
{
    public RenderedArtifact Render(FormSchemaSnapshot snapshot, TypeScriptModelGenerationModel model, PlannedArtifact planned, CancellationToken cancellationToken)
    {

        (string Content, string Hash)? original = planned.Artifact.BaselineBacked ? baseline.Read(planned.Artifact.OriginalRelativePath) : null;
        var content = renderer.Render(model, cancellationToken);
        var name = model.Target.ModuleName;
        if (!content.Contains($"export interface {name}FormValues", StringComparison.Ordinal) ||
            !content.Contains($"export interface {name}Entity", StringComparison.Ordinal) ||
            !content.Contains($"export type {name}CreateRequest", StringComparison.Ordinal) ||
            !content.Contains($"export type {name}PatchRequest", StringComparison.Ordinal) ||
            !content.Contains($"export function empty{name}()", StringComparison.Ordinal))
            throw new GenerationException("OUTPUT_STRUCTURE", "Expected model exports missing.");
        var diagnostics = new List<GenerationDiagnostic>
        {
            new("REVIEWED_MODEL_CONTRACT", "warning", "API membership, nullability and initial values follow the reviewed target DTO/model contract, not form placement or UI requiredness."),
            new("NATIVE_VALIDATION_REQUIRED", "warning", "Structural checks only. Compile the preview with the actual target application before use.")
        };
        if (model.Target.HasRowVersion)
            diagnostics.Add(new("ROWVERSION_CONTRACT", "info",  $"{name} rowVersion is a base64 JSON string on entity and PATCH, from the reviewed backend DTO, not an AppColumns row."));
        return new("TypeScriptModel", planned.Artifact.RelativePath, content, engine.Version, Hash(Encoding.UTF8.GetBytes(content)),
            model.FormFields.Count + model.EntityFields.Count, original?.Content, original?.Hash,
            Hash(JsonSerializer.SerializeToUtf8Bytes(snapshot)), diagnostics);
    }

    private static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
}
