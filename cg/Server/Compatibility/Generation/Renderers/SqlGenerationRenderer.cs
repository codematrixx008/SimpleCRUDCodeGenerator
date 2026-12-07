using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Renderers;

public sealed class SqlGenerationRenderer(ITemplateEngine engine)
{
    public string RenderTable(SqlGenerationModel model, CancellationToken ct) =>
        engine.Render("sql.table", new SqlTemplateModel(model.TableName, model.Definitions, []), ct);
    public string RenderGridMetadata(SqlGenerationModel model, CancellationToken ct) =>
        engine.Render("sql.grid-metadata", new SqlTemplateModel(model.TableName, [], model.SeedStatements), ct);
    public string Version => engine.Version;
}
