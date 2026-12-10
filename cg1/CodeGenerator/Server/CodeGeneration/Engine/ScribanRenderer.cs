using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using Scriban;
using Scriban.Runtime;

namespace CodeGenerator.Api.CodeGeneration.Engine;

// Same Scriban package and timeout/size principles as the existing renderer, without its old manifest/context dispatch.
internal static class ScribanRenderer
{
    public static string Render(string templateText, string source, IReadOnlyDictionary<string, string> tokens, CancellationToken ct)
    {
        var globals = new ScriptObject();
        foreach (var token in tokens) globals.SetValue(token.Key, token.Value, true);
        return Render(templateText, source, globals, ct);
    }

    internal static string Render(string templateText, string source, ScriptObject globals, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        if (templateText.Length > 256_000) throw new InvalidOperationException("Template exceeds Phase 01 limit: " + source);
        var template = Template.Parse(templateText, source);
        if (template.HasErrors) throw new InvalidOperationException("Template parse: " + string.Join("\n", template.Messages));
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(5));
        // Tokens own their complete indentation (CodeIndentation.Rebase).
        // AutoIndent stays off to avoid double indenting existing multiline tokens.
        var context = new TemplateContext
        {
            StrictVariables = true, EnableRelaxedMemberAccess = false, EnableRelaxedIndexerAccess = false,
            EnableRelaxedFunctionAccess = false, LoopLimit = 2000, RecursiveLimit = 30,
            LimitToString = 2_000_000, NewLine = "\n", AutoIndent = false, CancellationToken = timeout.Token
        };
        context.PushCulture(System.Globalization.CultureInfo.InvariantCulture);
        context.PushGlobal(globals);
        var rendered = template.Render(context).Replace("\r\n", "\n");
        if (rendered.Length > 2_000_000) throw new InvalidOperationException("Output limit: " + source);
        ct.ThrowIfCancellationRequested();
        return rendered;
    }
}
