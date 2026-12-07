using CodeGenerator.Api.Generation.Models;

namespace CodeGenerator.Api.Templating;

public interface ITemplateEngine
{
    string Render<TModel>(string templateKey, TModel model, CancellationToken cancellationToken = default);
    string Version { get; }
}
