using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Services;

public sealed class GenerationService(FormSchemaReadRepository repository, FormSchemaResolver resolver,
    FormSchemaValidator validator, FormSchemaRenderer renderer, ITemplateEngine engine,
    BaselineSourceReader baseline, GeneratedSourceValidator outputValidator)
{
    public async Task<RenderedArtifact> PreviewAsync(GenerationRequest request, CancellationToken cancellationToken)
    {
        if (request.PageId <= 0 || request.ChildTabId <= 0 || string.IsNullOrWhiteSpace(request.ExpectedRevision))
            throw new GenerationException("INVALID_REQUEST", "Saved page, child tab and revision are required.");
        var snapshot = await repository.LoadAsync(request.PageId, cancellationToken) ?? throw new GenerationException("PAGE_NOT_FOUND", "Saved page not found.");
        return Render(snapshot, resolver.Resolve(snapshot, request), null, cancellationToken);
    }

    public RenderedArtifact Render(FormSchemaSnapshot snapshot, FormSchemaGenerationModel model, PlannedArtifact? planned, CancellationToken cancellationToken)
    {
        if (planned is not null) model = model with { PlannedImports = planned.Imports };

        validator.Validate(model);
        validator.ValidateTarget(model.Target);
        (string Content, string Hash)? original = planned?.Artifact.BaselineBacked == false ? null : baseline.Read(planned?.Artifact.OriginalRelativePath ?? model.Target.RelativePath);
        var content = renderer.Render(model, cancellationToken);
        var diagnostics = outputValidator.Validate(content, model).ToList();
        if (model.Target.Region is { } region)
        {
            diagnostics.Add(new("AUTHORED_REGION_PRESERVED", "warning", "Only the reviewed schema array was regenerated. Original imports, companion exports, validation and other declarations remain intact."));
            if (region.VirtualFields.Length > 0 || region.Guards.Any(g => g.Placement is not null))
                diagnostics.Add(new("REVIEWED_PLACEMENT_CONTRACT", "warning", "Selected virtual fields and explicit placement labels use the reviewed original target contract; no new database columns are invented."));
            if (model.Target.RelativePath.EndsWith("/appChoice.schema.ts", StringComparison.Ordinal))
                diagnostics.Add(new("MULTIPLE_SCHEMA_DECLARATIONS", "warning", "This preview regenerates only the selected declaration against the pinned baseline. Other declarations are preserved; do not treat independent previews as a combined update."));
        }
        if (model.Target.PreservedPattern is { } pattern && model.Fields.Any(f => f.FieldName == pattern.FieldName))
            diagnostics.Add(new("AUTHORED_RULE_PRESERVED", "warning", "Original authored regex preserved from the reviewed pinned target contract; it is not present in the SQL seed."));
        return new("FormSchema", planned?.Artifact.RelativePath ?? model.Target.RelativePath, content, engine.Version,
            Hash(Encoding.UTF8.GetBytes(content)), model.Fields.Count, original?.Content, original?.Hash,
            Hash(JsonSerializer.SerializeToUtf8Bytes(snapshot)), diagnostics);
    }
    private static string Hash(byte[] value) => Convert.ToHexString(SHA256.HashData(value)).ToLowerInvariant();
}
