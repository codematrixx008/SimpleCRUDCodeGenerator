using System.Text.Json;
using System.Security.Cryptography;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;

var root = Path.GetFullPath(args.Length == 1 ? args[0] : ".");
ModuleIdentityChecks.Run(root);
await ModuleSharedBackendChecks.RunAsync(root);
await ModuleSharedFrontendChecks.RunAsync(root);
await DeclaredSectionFixtureChecks.RunAsync(Path.Combine(root, "Server"));
var fixture = JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root, "tests/fixtures/ar02-reverse/departments.json")))!;
var pageId = fixture.Layout.Document.AppPages.Single().PageID;
var model = ModuleCodeGenerator.WithRepositoryNotes(GenerationMetadataBuilder.Build(fixture, pageId));
var engine = new ModuleCodeGenerator(Path.Combine(root, "Server"));
var files = await engine.RenderAsync(model);
if (files.Count != 23 || files.Count(f => f.TemplateId.StartsWith('B')) != 9 || files.Select(f => f.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != 23)
    throw new Exception("Unexpected legacy inventory");
var temp = Path.Combine(Path.GetTempPath(), "smartoffice-native-fixture-" + Guid.NewGuid().ToString("N"));
try
{
    var writer = new PrivateOutputWriter(temp);
    var result = await writer.WriteAsync(pageId, model.Revision, model.ModuleKey, files, model.ReviewNotes, [], default);
    var second = await writer.WriteAsync(pageId, model.Revision, model.ModuleKey, files, model.ReviewNotes, [], default);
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
    var tree = await reader.TreeAsync(runId, default);
    IEnumerable<string> Leaves(IEnumerable<CodeGenerator.Api.CodeGeneration.Contracts.GeneratedFileNode> nodes) => nodes.SelectMany(n => n.IsDirectory ? Leaves(n.Children) : new[] { n.RelativePath });
    var leaves = Leaves(tree).ToHashSet(StringComparer.Ordinal);
    if (!leaves.SetEquals(second.Artifacts.Select(a => a.RelativePath).Append("generation-manifest.json"))) throw new Exception("Tree inventory mismatch");
    foreach (var artifact in second.Artifacts)
    {
        var content = await reader.FileAsync(runId, artifact.RelativePath, default);
        if (content.Content != files.Single(f => f.RelativePath == artifact.RelativePath).Content) throw new Exception("Viewer source differs from generated source");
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
