using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeGenerator.Api.Generation.Discovery;

public sealed record CSharpDeclaredType(string Name, string Namespace, string Kind, string Accessibility, string? ContainingType);
public sealed record CSharpSourceInventory(string Path, IReadOnlyList<CSharpDeclaredType> Types, IReadOnlyList<string> Usings, int ParseErrors);

// Syntax discovery only. This does not load a target assembly, run a build or execute target code.
public static class CSharpSourceDiscovery
{
    public static CSharpSourceInventory Inspect(string path, string source, CancellationToken ct = default)
    {
        var tree = CSharpSyntaxTree.ParseText(source, new CSharpParseOptions(LanguageVersion.CSharp12), path, cancellationToken: ct);
        var root = tree.GetCompilationUnitRoot(ct);
        var types = new List<CSharpDeclaredType>();
        foreach (var node in root.DescendantNodes().Where(n => n is BaseTypeDeclarationSyntax or DelegateDeclarationSyntax))
        {
            ct.ThrowIfCancellationRequested();
            var (name, modifiers) = node switch {
                BaseTypeDeclarationSyntax type => (type.Identifier.ValueText, type.Modifiers),
                DelegateDeclarationSyntax type => (type.Identifier.ValueText, type.Modifiers),
                _ => throw new InvalidOperationException("Unexpected declaration") };
            var ns = string.Join(".", node.Ancestors().OfType<BaseNamespaceDeclarationSyntax>().Reverse().Select(n => n.Name.ToString()));
            var parent = string.Join(".", node.Ancestors().OfType<BaseTypeDeclarationSyntax>().Reverse().Select(n => n.Identifier.ValueText));
            var access = string.Join(" ", modifiers.Where(m => m.IsKind(SyntaxKind.PublicKeyword) || m.IsKind(SyntaxKind.InternalKeyword) ||
                m.IsKind(SyntaxKind.PrivateKeyword) || m.IsKind(SyntaxKind.ProtectedKeyword) || m.IsKind(SyntaxKind.FileKeyword)).Select(m => m.ValueText));
            types.Add(new(name, ns, node.Kind().ToString(), access.Length == 0 ? parent.Length == 0 ? "internal" : "private" : access,
                parent.Length == 0 ? null : parent));
        }
        var imports = root.DescendantNodes().OfType<UsingDirectiveSyntax>().Select(u => u.ToString()).Distinct(StringComparer.Ordinal).ToArray();
        return new(path, types, imports, tree.GetDiagnostics(ct).Count(d => d.Severity == DiagnosticSeverity.Error));
    }
}
