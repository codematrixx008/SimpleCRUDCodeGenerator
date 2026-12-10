using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Text;

namespace CodeGenerator.Api.CodeGeneration.Formatting;

internal static class CSharpSourceFormatter
{
    internal static string Format(string source, string path, CancellationToken ct)
    {
        var tree = CSharpSyntaxTree.ParseText(source, cancellationToken: ct);
        RequireSyntax(tree, path, ct);
        var original = tree.GetRoot(ct);
        var formatted = original.NormalizeWhitespace(indentation: "    ", eol: "\n", elasticTrivia: false)
            .ToFullString().TrimEnd() + "\n";
        formatted = WrapLongLists(formatted, ct);
        var final = CSharpSyntaxTree.ParseText(formatted, cancellationToken: ct);
        RequireSyntax(final, path, ct);
        var root = final.GetRoot(ct);
        // Formatting must not modify C# tokens, including SQL/string literals.
        if (!SyntaxFactory.AreEquivalent(original, root, topLevel: false) || !original.DescendantTokens().Select(t => t.Text)
            .SequenceEqual(root.DescendantTokens().Select(t => t.Text), StringComparer.Ordinal))
            throw new InvalidOperationException("C# formatter changed source tokens: " + path);
        return formatted;
    }

    // Roslyn whitespace normalization is not a line-width formatter. Wrap long
    // argument/parameter lists using syntax-token boundaries and whitespace-only
    // edits. Never split string/SQL literals, comments, or directives.
    private static string WrapLongLists(string source, CancellationToken ct)
    {
        const int preferredWidth = 120;
        for (var pass = 0; pass < 4; pass++)
        {
            var tree = CSharpSyntaxTree.ParseText(source, cancellationToken: ct);
            var text = tree.GetText(ct);
            var changes = new List<TextChange>();
            var usedLines = new HashSet<int>();
            var candidates = tree.GetRoot(ct).DescendantNodes().Where(node => node switch
            {
                ArgumentListSyntax args => args.Arguments.Count > 1,
                ParameterListSyntax parameters => parameters.Parameters.Count > 1,
                _ => false
            }).OrderByDescending(node => node.Span.Length);
            foreach (var node in candidates)
            {
                ct.ThrowIfCancellationRequested();
                if (node.Span.Length < 40 || node.Ancestors().Any(n => n is InterpolatedStringExpressionSyntax)) continue;
                var line = text.Lines.GetLineFromPosition(node.SpanStart);
                if (line.Span.Length <= preferredWidth || node.Span.End > line.End || usedLines.Contains(line.LineNumber)) continue;
                var indent = new string(' ', text.ToString(line.Span).TakeWhile(ch => ch == ' ').Count());
                var open = node.GetFirstToken();
                var close = node.GetLastToken();
                var proposed = new List<TextChange>();
                bool Add(SyntaxToken left, SyntaxToken right, string replacement)
                {
                    var span = TextSpan.FromBounds(left.Span.End, right.SpanStart);
                    if (!string.IsNullOrWhiteSpace(text.ToString(span))) return false;
                    proposed.Add(new TextChange(span, replacement));
                    return true;
                }
                if (!Add(open, open.GetNextToken(), "\n" + indent + "    ") ||
                    !Add(close.GetPreviousToken(), close, "\n" + indent)) continue;
                var separators = node.ChildTokens().Where(token => token.IsKind(SyntaxKind.CommaToken));
                if (!separators.All(comma => comma.GetNextToken() == close || Add(comma, comma.GetNextToken(), "\n" + indent + "    "))) continue;
                changes.AddRange(proposed);
                usedLines.Add(line.LineNumber);
            }
            if (changes.Count == 0) break;
            source = text.WithChanges(changes.OrderBy(change => change.Span.Start)).ToString();
        }
        return source;
    }

    internal static void RequireSyntax(SyntaxTree tree, string path, CancellationToken ct)
    {
        var errors = tree.GetDiagnostics(ct).Where(d => d.Severity == DiagnosticSeverity.Error).Take(5).ToArray();
        if (errors.Length != 0)
            throw new InvalidOperationException("Generated C# syntax: " + path + ": " + string.Join("; ", errors.Select(d => d.GetMessage())));
    }
}
