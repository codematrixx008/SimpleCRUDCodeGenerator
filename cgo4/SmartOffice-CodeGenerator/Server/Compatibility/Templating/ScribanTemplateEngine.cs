using CodeGenerator.Api.Generation.Models;
using Scriban;

namespace CodeGenerator.Api.Templating;

public sealed class ScribanTemplateEngine(TemplateRepository repository) : ITemplateEngine
{
    public string Version => repository.Version;
    public string Render<TModel>(string templateKey, TModel model, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var template = Template.Parse(repository.Read(templateKey), templateKey);
        if (template.HasErrors) throw new GenerationException("TEMPLATE_PARSE", string.Join("\n", template.Messages));
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromSeconds(5));
        var context = TemplateContextFactory.Create(model);
        context.CancellationToken = timeout.Token;
        try
        {
            var result = template.Render(context).Replace("\r\n", "\n").TrimEnd() + "\n";
            if (result.Length > 2_000_000) throw new GenerationException("OUTPUT_LIMIT", "Generated output is too large.");
            return result;
        }
        catch (Scriban.Syntax.ScriptRuntimeException ex)
        { throw new GenerationException("TEMPLATE_RUNTIME", ex.Message); }
    }
}
