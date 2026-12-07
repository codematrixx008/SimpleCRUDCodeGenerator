using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Templating;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

namespace CodeGenerator.Api.Generation.Renderers;

public sealed class ReviewedModuleRenderer(ITemplateEngine engine)
{
    public string Render(string key, ReviewedModuleTemplateModel model, CancellationToken ct, bool cSharp = false)
    {
        var content = engine.Render(key, model, ct);
        return cSharp ? CSharpSyntaxTree.ParseText(content, cancellationToken: ct).GetRoot(ct)
            .NormalizeWhitespace(indentation: "    ", eol: "\n").ToFullString() + "\n" : content;
    }
}
