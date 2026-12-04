using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Registry;

namespace CodeGenerator.Api.Generation.Resolvers;

public static class CSharpNamespaceResolver
{
    public static void ValidateSource(string content, string rootNamespace)
    {
        var syntax = Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree.ParseText(content);
        if (syntax.GetDiagnostics().Any(diagnostic => diagnostic.Severity == Microsoft.CodeAnalysis.DiagnosticSeverity.Error))
            throw new GenerationException("CSHARP_SYNTAX", "Rendered C# module contains invalid syntax.");
        var declarations = syntax.GetRoot().DescendantNodes().OfType<Microsoft.CodeAnalysis.CSharp.Syntax.BaseNamespaceDeclarationSyntax>().ToArray();
        if (declarations.Length == 0 || declarations.Any(declaration => declaration.Name.ToString() != rootNamespace &&
            !declaration.Name.ToString().StartsWith(rootNamespace + ".", StringComparison.Ordinal)))
            throw new GenerationException("NAMESPACE_CONTRACT", "Rendered C# module namespace differs from the reviewed API root.");
    }

    public static IReadOnlyList<string> Resolve(string currentNamespace, IEnumerable<SymbolReference> references, SymbolRegistry symbols)
    {
        var resolved = references.Select(r => symbols.Get(r.SymbolId)).ToArray();
        if (resolved.Any(s => string.IsNullOrWhiteSpace(s.Namespace)))
            throw new GenerationException("NAMESPACE_MISSING", "C# symbol namespace must be explicitly registered.");
        if (resolved.GroupBy(s => s.ExportedName).Any(g => g.Select(s => s.Namespace).Distinct().Count() > 1))
            throw new GenerationException("NAMESPACE_COLLISION", "Ambiguous C# type name requires a reviewed alias.");
        return resolved.Select(s => s.Namespace!).Where(n => n != currentNamespace).Distinct(StringComparer.Ordinal)
            .OrderBy(n => n, StringComparer.Ordinal).ToArray();
    }
}
