using CodeGenerator.Api.Generation.Planners;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Services;

public sealed class FormTsxGenerationService(FormSchemaReadRepository repository, FormTsxResolver resolver,
    FormTsxRenderer renderer, ITemplateEngine engine, BaselineSourceReader baseline)
{
    public async Task<RenderedArtifact> PreviewAsync(GenerationRequest request, CancellationToken cancellationToken)
    {
        if (request.PageId <= 0 || request.ChildTabId <= 0 || string.IsNullOrWhiteSpace(request.ExpectedRevision))
            throw new GenerationException("INVALID_REQUEST", "Saved page, child tab and revision are required.");
        var snapshot = await repository.LoadAsync(request.PageId, cancellationToken) ??
            throw new GenerationException("PAGE_NOT_FOUND", "Saved page not found.");
        return Render(snapshot, resolver.Resolve(snapshot, request), null, cancellationToken);
    }

    public RenderedArtifact Render(FormSchemaSnapshot snapshot, FormTsxGenerationModel model, PlannedArtifact? planned, CancellationToken cancellationToken)
    {
        if (planned is not null) model = model with { PlannedImports = planned.Imports };

        (string Content, string Hash)? original = planned?.Artifact.BaselineBacked == false ? null : baseline.Read(planned?.Artifact.OriginalRelativePath ?? model.Target.RelativePath);
        var content = renderer.Render(model, cancellationToken);
        if (!content.Contains("export function " + model.Target.ComponentName + "(" + FormTsxRenderer.ComponentParameters(model.Target) + ")", StringComparison.Ordinal) ||
            !content.Contains("<BsFieldScope", StringComparison.Ordinal))
            throw new GenerationException("OUTPUT_STRUCTURE", "Expected form component or scope missing.");
        var diagnostics = new List<GenerationDiagnostic>
        {
            new("NATIVE_VALIDATION_REQUIRED", "warning", "Structural checks only. Compile this preview with the existing target schema and application before use."),
            new("FORM_SCHEMA_SYNC", "warning", "Use the Form Schema generated from the same committed design; this artifact does not regenerate or publish it.")
        };
        if (!FormTsxRenderer.UsesResponsiveFlow(model) || model.Sections.Any(s => !FormTsxRenderer.UsesStack(s)))
            diagnostics.Add(new("EXPLICIT_GRID_LAYOUT", "warning", "Explicit CSS grid preserves logical row/column placement. Responsive behavior and pixel heights require target browser verification."));
        if (model.Sections.Any(s => !s.UseBaselineIdentity))
            diagnostics.Add(new("SECTION_IDENTITY", "warning", "Committed numeric section/layout identities are emitted directly for new or changed sections. Verify the target metadata deployment.") );
        return new("FormTsx", planned?.Artifact.RelativePath ?? model.Target.RelativePath, content, engine.Version, Hash(Encoding.UTF8.GetBytes(content)),
            model.Sections.Sum(s => s.Controls.Count), original?.Content, original?.Hash,
            Hash(JsonSerializer.SerializeToUtf8Bytes(snapshot)), diagnostics);
    }
    private static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
}
