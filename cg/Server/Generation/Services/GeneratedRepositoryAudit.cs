using System.Text.Json;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Preserve compiled repository checks while allowing additive generated ports.</summary>
internal static class GeneratedRepositoryAudit
{
    internal const string RelativePath = "server/tests/Architecture.RepositoryContracts.Smoke/Program.cs";
    private const string ReferenceHash = "2af5346b8262c28981dbdccf8e9a1a9487df5f6bad193c7a93323878b3b42061";
    private const string CountAssertion = "Check(ports.Length == 30, \"Unexpected application port inventory; review the matrix.\");";

    internal static string Extend(string current, string? ancestor, string contentRoot)
    {
        var files = Ac01Baseline.Verify(contentRoot, default);
        var root = Ac01Baseline.SourceRoot(contentRoot);
        var bytes = File.ReadAllBytes(Path.Combine(root, RelativePath));
        if (WorkspaceSourceReader.Hash(bytes) != ReferenceHash)
            throw new WorkspaceException("AC01_BASELINE_CHANGED", "AC01 trusted repository smoke differs.");
        var reference = WorkspaceSourceReader.Decode(bytes).Text!;
        if (ancestor is null ? current != reference : current != ancestor)
            throw new WorkspaceException("INTEGRATION_REPOSITORY_AUDIT_EDITED", "Preserve and review authored repository smoke changes before generation.", 409);

        var identities = files.Where(file => file.RelativePath.StartsWith("server/ptsOffice.Api/", StringComparison.Ordinal) &&
                file.RelativePath.EndsWith("Repository.cs", StringComparison.Ordinal) && Path.GetFileName(file.RelativePath).StartsWith('I'))
            .Select(file => {
                var tree = CSharpSyntaxTree.ParseText(File.ReadAllText(Path.Combine(root, file.RelativePath))).GetRoot();
                var port = tree.DescendantNodes().OfType<InterfaceDeclarationSyntax>().Single();
                var ns = port.Ancestors().OfType<BaseNamespaceDeclarationSyntax>().Single().Name.ToString();
                return ns + "." + port.Identifier.ValueText;
            }).OrderBy(name => name, StringComparer.Ordinal).ToArray();
        // This count binds extraction to the exact original matrix; emitted checks use identities.
        if (identities.Length != 30 || identities.Distinct(StringComparer.Ordinal).Count() != identities.Length ||
            reference.Split(CountAssertion).Length != 2)
            throw new WorkspaceException("AC01_BASELINE_CHANGED", "AC01 repository smoke inventory differs.");
        var declarations = "string[] referencePorts = [\n" +
            string.Join("\n", identities.Select(name => "    " + JsonSerializer.Serialize(name) + ",")) + "\n];\n" +
            "foreach (var identity in referencePorts)\n" +
            "    Check(ports.Any(port => port.FullName == identity), $\"Missing reference repository port: {identity}\");";
        return reference.Replace(CountAssertion, declarations, StringComparison.Ordinal);
    }
}
