using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Renderers;

public sealed class ReactDetailRenderer(ITemplateEngine engine) : IArtifactRenderer<ReactDetailGenerationModel>
{
    public string Render(ReactDetailGenerationModel model, CancellationToken cancellationToken = default) =>
        engine.Render("react.detail-page", model, cancellationToken);
}
