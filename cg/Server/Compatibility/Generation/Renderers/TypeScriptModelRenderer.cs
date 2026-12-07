using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Renderers;

public sealed class TypeScriptModelRenderer(ITemplateEngine engine) : IArtifactRenderer<TypeScriptModelGenerationModel>
{
    public string Render(TypeScriptModelGenerationModel model, CancellationToken cancellationToken = default) =>
        engine.Render("react.typescript-model", model, cancellationToken);
}
