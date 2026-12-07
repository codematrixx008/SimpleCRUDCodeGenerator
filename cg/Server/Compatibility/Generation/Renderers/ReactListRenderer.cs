using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Renderers;

public sealed class ReactListRenderer(ITemplateEngine engine) : IArtifactRenderer<ReactListGenerationModel>
{
    public string Render(ReactListGenerationModel model, CancellationToken cancellationToken = default) =>
        engine.Render("react.list-page", model, cancellationToken);
}
