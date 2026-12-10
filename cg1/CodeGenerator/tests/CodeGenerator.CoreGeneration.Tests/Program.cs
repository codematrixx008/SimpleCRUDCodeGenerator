using System.Text.Json;
using System.Security.Cryptography;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;

var compact = "class Example{void M(){try{Call(\"SQL  literal\", \"second long argument for formatting\", \"third long argument for formatting\", \"fourth long argument for formatting\");}catch(System.Exception){throw;}}}";
var formattedCSharp = CodeGenerator.Api.CodeGeneration.Formatting.CSharpSourceFormatter.Format(compact, "Example.cs", default);
if (!formattedCSharp.Contains("\n    void M()") || !formattedCSharp.Contains("SQL  literal") ||
    formattedCSharp != CodeGenerator.Api.CodeGeneration.Formatting.CSharpSourceFormatter.Format(formattedCSharp, "Example.cs", default))
    throw new Exception("C# formatter indentation, literal or idempotence failure");
if (CodeGenerator.Api.CodeGeneration.Formatting.CodeIndentation.Rebase("    <A>\n      <B/>\n    </A>", 10) != "          <A>\n            <B/>\n          </A>")
    throw new Exception("Multiline indentation regression");
var root = Path.GetFullPath(args.Length == 1 ? args[0] : ".");
TemplateFirstChecks.Run(root);
ModuleIdentityChecks.Run(root);
await ModuleSharedBackendChecks.RunAsync(root);
await ModuleSharedFrontendChecks.RunAsync(root);
await DeclaredSectionFixtureChecks.RunAsync(Path.Combine(root, "Server"));
var fixture = JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root, "tests/fixtures/ar02-reverse/departments.json")))!;
var pageId = fixture.Layout.Document.AppPages.Single().PageID;
var model = ModuleCodeGenerator.WithRepositoryNotes(GenerationMetadataBuilder.Build(fixture, pageId));
var engine = new ModuleCodeGenerator(Path.Combine(root, "Server"));
var files = await engine.RenderAsync(model);
var repeatRaw = await engine.RenderAsync(model);
if (!files.Select(f => (f.TemplateId, f.RelativePath, f.Content)).SequenceEqual(repeatRaw.Select(f => (f.TemplateId, f.RelativePath, f.Content))))
    throw new Exception("Non-deterministic intermediate generation");
foreach (var file in files.Where(f => f.RelativePath.EndsWith(".cs", StringComparison.Ordinal)))
{
    var syntax = Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree.ParseText(file.Content);
    if (syntax.GetDiagnostics().Any(d => d.Severity == Microsoft.CodeAnalysis.DiagnosticSeverity.Error))
        throw new Exception("Invalid intermediate C# source: " + file.RelativePath);
}

if (files.Count != 23 || files.Count(f => f.TemplateId.StartsWith('B')) != 9 || files.Select(f => f.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != 23)
    throw new Exception("Unexpected legacy inventory");
var temp = Path.Combine(Path.GetTempPath(), "smartoffice-native-fixture-" + Guid.NewGuid().ToString("N"));
try
{
    var writer = new PrivateOutputWriter(temp, root);
    var formattedFiles = await new CodeGenerator.Api.CodeGeneration.Formatting.GeneratedSourceFormatter(root).FormatAsync(files, default);
    // Optional test-only evidence. Does not change production generation or output publication.
    if (Environment.GetEnvironmentVariable("SMARTOFFICE_TFA_CAPTURE_DIR") is { Length: > 0 } capture)
    {
        var evidenceRoot = Path.GetFullPath(capture);
        if (Directory.Exists(evidenceRoot) || File.Exists(evidenceRoot))
            throw new InvalidOperationException("TFA capture directory must be a new path.");
        foreach (var (name, artifacts) in new[] { ("intermediate", files), ("formatted", formattedFiles) })
            foreach (var artifact in artifacts)
            {
                var target = Path.Combine(evidenceRoot, name, artifact.RelativePath);
                Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                File.WriteAllText(target, artifact.Content);
            }
    }

    var result = await writer.WriteAsync(pageId, model.Revision, model.ModuleKey, files, model.ReviewNotes, [], default);
    var second = await writer.WriteAsync(pageId, model.Revision, model.ModuleKey, files, model.ReviewNotes, [], default);
    if (!result.Artifacts.Select(a => (a.RelativePath, a.Sha256)).SequenceEqual(second.Artifacts.Select(a => (a.RelativePath, a.Sha256)))) throw new Exception("Non-deterministic formatted source hashes");
    var badSyntax = files.Select(f => f.RelativePath.EndsWith(".tsx") ? f with { Content = "const broken = <Open>;" } : f).ToArray();
    try { await writer.WriteAsync(pageId, model.Revision, model.ModuleKey, badSyntax, [], [], default); throw new Exception("Invalid TSX accepted"); }
    catch (InvalidOperationException) { }
    if (result.OutputDirectory == second.OutputDirectory) throw new Exception("Runs must be separate");
    foreach (var artifact in result.Artifacts)
    {
        var bytes = File.ReadAllBytes(Path.Combine(temp, result.OutputDirectory, artifact.RelativePath));
        if (!Convert.ToHexString(SHA256.HashData(bytes)).Equals(artifact.Sha256, StringComparison.OrdinalIgnoreCase)) throw new Exception("Manifest hash mismatch");
    }
    var invalid = files.ToArray(); invalid[0] = invalid[0] with { RelativePath = "../outside.cs" };
    try { await writer.WriteAsync(pageId, model.Revision, model.ModuleKey, invalid, [], [], default); throw new Exception("Unsafe path accepted"); }
    catch (InvalidOperationException) { }
    if (Directory.GetDirectories(Path.Combine(temp, "GeneratedOutput")).Length != 2) throw new Exception("Unexpected published run");
    Console.WriteLine("PASS legacy source fixture, private output hashes, unique run and invalid path rejection; no SQL or host application tested");
    // Actual native reader exercises the real writer's manifest format, not mocked API data.
    var reader = new GeneratedOutputReader(temp);
    var runId = second.OutputDirectory.Split('/')[1];
    var latest = await reader.LatestAsync(pageId, default);
    if (latest is null || latest.RunId != runId && latest.OutputDirectory != result.OutputDirectory) throw new Exception("Latest completed run missing");
    if (await reader.LatestAsync(int.MaxValue, default) is not null) throw new Exception("Other page output leaked");
    var incomplete = Path.Combine(temp, "GeneratedOutput", ".pending-fake"); Directory.CreateDirectory(incomplete);
    // HF07: a valid-looking final directory without a committed manifest must not be visible.
    var unfinishedId = model.ModuleKey + "-99991231-235959-" + Guid.NewGuid().ToString("N");
    var unfinished = Path.Combine(temp, "GeneratedOutput", unfinishedId);
    Directory.CreateDirectory(unfinished);
    File.Copy(Path.Combine(temp, second.OutputDirectory, "generation-manifest.json"), Path.Combine(unfinished, "generation-manifest.json.pending"));
    var stillLatest = await reader.LatestAsync(pageId, default);
    if (stillLatest is null || stillLatest.OutputDirectory != latest.OutputDirectory) throw new Exception("Uncommitted run exposed or previous run lost");
    try { await reader.TreeAsync(unfinishedId, default); throw new Exception("Uncommitted tree exposed"); }
    catch (FileNotFoundException) { }
    var tree = await reader.TreeAsync(runId, default);
    IEnumerable<string> Leaves(IEnumerable<CodeGenerator.Api.CodeGeneration.Contracts.GeneratedFileNode> nodes) => nodes.SelectMany(n => n.IsDirectory ? Leaves(n.Children) : new[] { n.RelativePath });
    var leaves = Leaves(tree).ToHashSet(StringComparer.Ordinal);
    if (!leaves.SetEquals(second.Artifacts.Select(a => a.RelativePath).Append("generation-manifest.json"))) throw new Exception("Tree inventory mismatch");
    foreach (var artifact in second.Artifacts)
    {
        var content = await reader.FileAsync(runId, artifact.RelativePath, default);
        if (content.Content != formattedFiles.Single(f => f.RelativePath == artifact.RelativePath).Content) throw new Exception("Viewer source differs from generated source");
    }
    var manifest = await reader.FileAsync(runId, "generation-manifest.json", default);
    if (manifest.Language != "json") throw new Exception("Manifest preview missing");
    async Task Reject<T>(Func<Task> action) where T : Exception { try { await action(); } catch (T) { return; } throw new Exception("Expected rejection: " + typeof(T).Name); }
    await Reject<ArgumentException>(() => reader.TreeAsync("../outside", default));
    await Reject<ArgumentException>(() => reader.FileAsync(runId, "../appsettings.json", default));
    await Reject<FileNotFoundException>(() => reader.FileAsync(runId, "client/src/modules/department/Unlisted.ts", default));
    var first = second.Artifacts[0]; var sourcePath = Path.Combine(temp, second.OutputDirectory, first.RelativePath);
    var original = File.ReadAllBytes(sourcePath); var changed = (byte[])original.Clone(); changed[0] ^= 1;
    await File.WriteAllBytesAsync(sourcePath, changed);
    await Reject<InvalidDataException>(() => reader.FileAsync(runId, first.RelativePath, default));
    await File.WriteAllBytesAsync(sourcePath, original);
    // Existing local root is trusted against concurrent filesystem replacement; linked files are rejected.
    if (!OperatingSystem.IsWindows())
    {
        var outside = Path.Combine(temp, "outside.txt"); await File.WriteAllBytesAsync(outside, original);
        File.Delete(sourcePath); File.CreateSymbolicLink(sourcePath, outside);
        await Reject<InvalidDataException>(() => reader.FileAsync(runId, first.RelativePath, default));
        File.Delete(sourcePath); await File.WriteAllBytesAsync(sourcePath, original);
    }
    Console.WriteLine("PASS real manifest recovery, tree, source equality, path/membership/hash and link rejection; native fixture only, no live SQL/browser");

}
finally { if (Directory.Exists(temp)) Directory.Delete(temp, true); }
