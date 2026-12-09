using System.Text;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

internal static class BaseProjectLineEndingChecks
{
    internal static void Run(string root)
    {
        var original = TestReferenceRoots.Bootstrap();
        var temporary = Path.Combine(Path.GetTempPath(), "cg-base-eol-" + Guid.NewGuid().ToString("N"));
        var copy = Path.Combine(temporary, "external-pack");
        var environment = new TestEnvironment(Path.Combine(temporary, "generator"));
        Directory.CreateDirectory(copy);
        try
        {
            var entries = BaseProjectProvider.Verify(original, default);
            var manifest = File.ReadAllBytes(Path.Combine(original, "base-project-manifest.json"));
            foreach (bool windows in new[] { false, true })
            {
                byte[] ConvertEol(byte[] bytes) => windows
                    ? Encoding.UTF8.GetBytes(Encoding.UTF8.GetString(BaseProjectProvider.NormalizeLf(bytes)).Replace("\n", "\r\n"))
                    : BaseProjectProvider.NormalizeLf(bytes);
                File.WriteAllBytes(Path.Combine(copy, "base-project-manifest.json"), ConvertEol(manifest));
                foreach (var entry in entries)
                {
                    var path = Path.Combine(copy, entry.RelativePath);
                    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                    var raw = File.ReadAllBytes(Path.Combine(original, entry.RelativePath));
                    File.WriteAllBytes(path, CodeGenerator.Api.Generation.Registry.ArtifactFilePolicy.Kind(entry.RelativePath) == CodeGenerator.Api.Generation.Registry.ArtifactContentKind.Binary ? raw : ConvertEol(raw));
                }
                var result = new ProjectSkeletonProvider(environment, paths: TestReferenceRoots.BootstrapPaths(environment, copy)).PlanBaseProject("EOL test", default);
                Require(result.Artifacts.Count == entries.Length, "Complete output");
                var byPath = entries.ToDictionary(e => e.RelativePath);
                foreach (var artifact in result.Artifacts)
                    Require(artifact.ExactCopyBytes is not null && WorkspaceSourceReader.Hash(artifact.ExactCopyBytes) == byPath[artifact.RelativePath].Sha256, "Exact output: " + artifact.RelativePath);
            }
            var sample = entries.First(e => e.RelativePath == "AGENTS.md");
            var samplePath = Path.Combine(copy, sample.RelativePath);
            File.AppendAllText(samplePath, " ");
            Reject(() => BaseProjectProvider.Verify(copy, default));
            File.WriteAllBytes(samplePath, File.ReadAllBytes(Path.Combine(original, sample.RelativePath)));
            File.AppendAllText(Path.Combine(copy, "base-project-manifest.json"), " ");
            Reject(() => BaseProjectProvider.Verify(copy, default));
            byte[] binary = [1, 13, 10, 2];
            var binaryEntry = new BaseProjectProvider.Entry("assets/example.png", WorkspaceSourceReader.Hash(binary), binary.Length);
            Require(BaseProjectProvider.VerifyBytes(binaryEntry, binary).SequenceEqual(binary), "Exact binary");
            Reject(() => BaseProjectProvider.VerifyBytes(binaryEntry, [1, 10, 2]));
            var text = Encoding.UTF8.GetBytes("a\nb\n");
            var textEntry = new BaseProjectProvider.Entry("client/example.ts", WorkspaceSourceReader.Hash(text), text.Length);
            Reject(() => BaseProjectProvider.VerifyBytes(textEntry, Encoding.UTF8.GetBytes("a\nb\n\n")));
            Reject(() => BaseProjectProvider.VerifyBytes(textEntry, Encoding.UTF8.GetBytes("a\rb\n")));
            Reject(() => BaseProjectProvider.VerifyBytes(textEntry, [0xef, 0xbb, 0xbf, .. text]));
            Require(BaseProjectProvider.SameTextContent(text, Encoding.UTF8.GetBytes("a\r\nb\r\n")), "Compatible framework EOL");
            Require(!BaseProjectProvider.SameTextContent(text, Encoding.UTF8.GetBytes("a\r\nc\r\n")), "Framework edit rejected");
            Console.WriteLine("PASS native BaseProject line-ending checks, full LF/CRLF plans, exact output, manifest/text/binary tamper rejection.");
        }
        finally { Directory.Delete(temporary, true); }
    }
    private static void Require(bool condition, string message) { if (!condition) throw new Exception(message); }
    private static void Reject(Action action)
    {
        try { action(); } catch (WorkspaceException e) when (e.Code == "BASE_PROJECT_CHANGED") { return; }
        throw new Exception("Expected BASE_PROJECT_CHANGED");
    }
    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "BaseProject.Eol.Tests";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
