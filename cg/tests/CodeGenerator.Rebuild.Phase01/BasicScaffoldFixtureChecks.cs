using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

// Offline-only acceptance of standard CRUD output from reviewed App metadata.
// Deliberately does NOT require exact authored module parity or authorize Apply.
internal static class BasicScaffoldFixtureChecks
{
    internal static async Task RunAsync(string serverPath, string fixturePath, string outputPath)
    {
        var server = Path.GetFullPath(serverPath);
        var output = Path.GetFullPath(outputPath);
        if (!File.Exists(Path.Combine(server, "CodeGenerator.Api.csproj")))
            throw new ArgumentException("Expected current generator Server directory.");
        if (File.Exists(output) || Directory.Exists(output) ||
            output.StartsWith(server + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Use a new disposable output directory outside Server, never a real target.");
        var snapshot = JsonSerializer.Deserialize<AppGenerationSnapshot>(await File.ReadAllTextAsync(fixturePath))
            ?? throw new InvalidOperationException("Missing fixture.");
        var doc = snapshot.Layout.Document;
        var page = doc.AppPages.Single();
        Require(doc.Revisions.GetValueOrDefault(page.PageID.ToString()) == "offline-basic-scaffold-not-db-revision", "Offline fixture marker required.");
        var model = GenerationMetadataBuilder.Build(snapshot, page.PageID);
        var expected = doc.AppLayoutMappings.Where(p => p.LayoutType == "Control").Select(p => p.ColumnID!.Value).ToHashSet();
        var writable = model.Fields.Where(f => f.FormCandidate).ToArray();
        Require(expected.SetEquals(writable.Select(f => f.ColumnId)), "Every scoped basic form field must be writable; no silent placeholders.");
        Require(expected.SetEquals(model.Fields.Where(f => f.FormSchema is not null).Select(f => f.ColumnId)), "Every scoped field must have schema.");
        var engine = new ModuleCodeGenerator(server);
        var files = await engine.RenderAsync(model);
        var repeated = await engine.RenderAsync(model);
        Require(files.Count == 23 && files.SequenceEqual(repeated), "Complete deterministic 23-file native render.");
        var form = files.Single(f => f.TemplateId == "R05").Content;
        var fields = Regex.Matches(form, "fieldName=\\{\\\"([^\\\"]+)\\\"\\}").Select(m => m.Groups[1].Value).ToHashSet(StringComparer.Ordinal);
        Require(fields.SetEquals(writable.Select(f => f.WireName)), "TSX control coverage, including repeated radio bindings.");
        Require(!form.Contains("Review required:", StringComparison.Ordinal), "No unsupported form placeholder.");
        var repo = files.Single(f => f.TemplateId == "B05").Content;
        Require(!repo.Contains("Repository write preview blocked", StringComparison.Ordinal), "Repository write contracts complete for scoped fixture.");
        foreach (var f in writable)
            Require(repo.Contains("v" + f.ColumnId + " = values." + f.PropertyName, StringComparison.Ordinal), "Missing repository parameter: " + f.PropertyName);
        foreach (var f in model.Fields.Where(f => !f.FormCandidate))
            Require(!repo.Contains("v" + f.ColumnId + " = values." + f.PropertyName, StringComparison.Ordinal), "Read-only field in write parameter list: " + f.PropertyName);
        var list = files.Single(f => f.TemplateId == "R06").Content;
        Require(list.Contains("mode=\"gridId\"", StringComparison.Ordinal) &&
            list.Contains("APPLICATION_GRID_IDS." + model.GridKey, StringComparison.Ordinal) &&
            model.GridId == doc.AppGrids.Single().GridID, "GridId/list generation.");
        var reader = files.Single(f => f.TemplateId == "B09").Content;
        foreach (var f in writable)
            Require(reader.Contains(JsonSerializer.Serialize(f.WireName), StringComparison.Ordinal), "Missing request wire field: " + f.WireName);
        foreach (var f in model.Fields.Where(f => f.SqlDataType == "uniqueidentifier"))
        {
            Require(!f.FormCandidate && repo.Contains("CONVERT(nvarchar(36)", StringComparison.Ordinal), "Read-only GUID string projection.");
            var column = snapshot.Layout.Columns.Single(c => c.ColumnId == f.ColumnId);
            var originalReadOnly = column.IsReadOnly;
            var originalIncluded = column.IncludedInForm;
            try
            {
                column.IsReadOnly = false;
                column.IncludedInForm = true;
                var rejected = false;
                try { CodeGenerator.Api.Services.SqlColumnMetadataRules.Validate(column, false); }
                catch (CodeGenerator.Api.Repositories.MetadataValidationException) { rejected = true; }
                Require(rejected, "Writable GUID must remain unsupported.");
            }
            finally { column.IsReadOnly = originalReadOnly; column.IncludedInForm = originalIncluded; }
        }
        foreach (var f in files.Where(f => f.RelativePath.EndsWith(".cs", StringComparison.OrdinalIgnoreCase)))
        {
            var errors = CSharpSyntaxTree.ParseText(f.Content).GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error).ToArray();
            Require(errors.Length == 0, f.RelativePath + ": " + string.Join("; ", errors.Select(e => e.ToString())));
        }
        // Render only. Files are not registered, deployed, executed, or written to the target.
        Directory.CreateDirectory(output);
        foreach (var f in files)
        {
            var dest = Path.Combine(output, "generated", f.RelativePath);
            Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
            await File.WriteAllTextAsync(dest, f.Content);
        }
        await File.WriteAllTextAsync(Path.Combine(output, "scaffold-result.json"), JsonSerializer.Serialize(new
        {
            Scope = "Native rendering and C# syntax only; no compile of generated application, no SQL, no Apply",
            page.PageID, model.GridId, WritableFields = writable.Select(f => f.WireName),
            ReadOnlyOrExcludedFields = model.Fields.Where(f => !f.FormCandidate).Select(f => f.WireName),
            model.ReviewNotes, FileCount = files.Count, Files = files.Select(f => f.RelativePath)
        }, new JsonSerializerOptions { WriteIndented = true }));
        Console.WriteLine($"PASS: {files.Count} native candidate files, {writable.Length} scoped fields; no Apply. See {output}.");
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException("Basic scaffold fixture: " + message);
    }
}
