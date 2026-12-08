namespace CodeGenerator.Api.Generation.Renderers;

public interface IArtifactRenderer<in TModel>
{
    string Render(TModel model, CancellationToken cancellationToken = default);
}
