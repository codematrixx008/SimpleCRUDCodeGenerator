using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Services.Designer;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Review committed grid metadata, not a deployable runtime schema.</summary>
internal static class GridSchemaReview
{
    public static RenderedArtifact Render(FormSchemaSnapshot snapshot, ReactListGenerationModel model, ResolvedModuleContract? standard = null)
    {
        var target = model.Target;
        if (standard is null && (target.ModuleKey != "departments" || target.GridId != 1011) ||
            standard is not null && standard.Registration != target)
            throw new GenerationException("GRID_REVIEW_SCOPE", "Select a reviewed or resolved standard grid.");
        var document = snapshot.Document;
        try { new DesignerSchemaValidator().Validate(document); }
        catch (MetadataValidationException ex)
        {
            throw new GenerationException("GRID_REVIEW_METADATA", ex.Message);
        }
        var grid = document.AppGrids.Single(g => g.GridID == model.GridId);
        var columns = document.AppGridColumns.Where(c => c.GridID == grid.GridID)
            .OrderBy(c => c.ColumnOrder).ThenBy(c => c.ColumnID).ToArray();
        var sources = document.AppGridSources.Where(s => s.GridID == grid.GridID).ToArray();
        // Preserve committed display settings verbatim. Do not include another grid or user preferences.
        var content = JsonSerializer.Serialize(new
        {
            reviewOnly = true,
            AppGrids = new[] { grid },
            AppGridColumns = columns,
            AppGridSources = sources
        }, new JsonSerializerOptions { WriteIndented = true }) + "\n";
        return new("GridSchema",  $"review/{target.ModuleKey}/grid-{target.GridId}.schema.json", content,
            "grid-review-v1", Hash(Encoding.UTF8.GetBytes(content)), columns.Length, null, null,
            Hash(JsonSerializer.SerializeToUtf8Bytes(snapshot)),
            [new("GRID_REVIEW_ONLY", "info", "Committed grid metadata review only. No SQL writes or workspace Apply. Runtime schema is loaded by GridId."),
             new("GRID_EXECUTION_CONTRACT_HELD", "warning", "ExecutionMode, route key, physical source authorization and live grid behavior are not verified by this preview.")]);
    }

    private static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
}
