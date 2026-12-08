using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.CodeGeneration.Metadata;
using System.Text.Json;

internal static class PreviewStagingChecks
{
    public static async Task RunAsync()
    {
        var scratch = Path.Combine(Path.GetTempPath(), "cg-staging-check-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(scratch);
        try
        {
            var metadata = new GenerationMetadata(1100, "test", 1, 1, "Department", "department", "Test", 1, 2, 3, 4, "Departments", "departments", [], [], [], null!);
            var result = await StagingFileWriter.WriteAsync(scratch, metadata, [new("test", "client/department.ts", "export {};\n")], default);
            var completed = Directory.GetDirectories(Path.Combine(scratch, "GeneratedOutput")).Single();
            using var manifest = JsonDocument.Parse(await File.ReadAllTextAsync(Path.Combine(completed, "preview-manifest.json")));
            if (manifest.RootElement.GetProperty("PageId").GetInt32() != 1100 ||
                await File.ReadAllTextAsync(Path.Combine(completed, "client", "department.ts")) != "export {};\n" ||
                Directory.EnumerateFiles(completed, "*.pending", SearchOption.AllDirectories).Any()) throw new Exception("Incomplete published preview");
            try
            {
                await StagingFileWriter.WriteAsync(scratch, metadata, [new("test", "../unsafe.ts", "")], default);
                throw new Exception("Expected unsafe output rejection");
            }
            catch (InvalidOperationException) { }
            if (Directory.GetDirectories(Path.Combine(scratch, "GeneratedOutput")).Length != 1) throw new Exception("Failed preview left incomplete output");
            var pending = Path.Combine(scratch, "preview-manifest.json.pending");
            var published = Path.Combine(scratch, "preview-manifest.json");
            await File.WriteAllTextAsync(pending, "complete");
            await StagingFileWriter.PublishAsync(pending, published, default);
            if (File.Exists(pending) || await File.ReadAllTextAsync(published) != "complete") throw new Exception("Manifest publication failed");
            try { await StagingFileWriter.PublishAsync(pending, published, default); throw new Exception("Expected collision"); }
            catch (IOException) { }
            using var canceled = new CancellationTokenSource();
            canceled.Cancel();
            try { await StagingFileWriter.PublishAsync(pending, published, canceled.Token); throw new Exception("Expected cancellation"); }
            catch (OperationCanceledException) { }
            if (OperatingSystem.IsWindows())
            {
                var attempts = 0;
                await StagingFileWriter.PublishAsync("unused", Path.Combine(scratch, "new"), default,
                    (_, _) => { if (++attempts < 3) throw new UnauthorizedAccessException("scanner busy"); }, (_, _) => Task.CompletedTask);
                if (attempts != 3) throw new Exception("Transient access denial was not retried");
                attempts = 0;
                try
                {
                    await StagingFileWriter.PublishAsync("unused", Path.Combine(scratch, "new"), default,
                        (_, _) => { attempts++; throw new IOException("disk failure"); }, (_, _) => Task.CompletedTask);
                    throw new Exception("Expected disk failure");
                }
                catch (IOException) { if (attempts != 1) throw new Exception("Unrelated IO was retried"); }
            }
            Console.WriteLine("PASS preview manifest publication, collision, cancellation, transient sharing and unrelated IO guards");
        }
        finally { Directory.Delete(scratch, true); }
    }
}
