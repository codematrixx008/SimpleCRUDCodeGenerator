using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;

// Offline test entrypoint only. Input is a saved-shaped snapshot, never reference TSX.
// The AR02 reference is read AFTER rendering; no target or SQL writes.
internal static class ReverseFixtureComparison
{
    private static bool IsCandidate(AppGenerationSnapshot s,int p,int c) { try{return GenerationMetadataBuilder.Build(s,p).Fields.Single(f=>f.ColumnId==c).FormCandidate;}catch(InvalidOperationException){return false;} }
    internal static async Task RunAsync(string serverPath, string fixturePath, string outputPath)
    {
        var server = Path.GetFullPath(serverPath);
        var output = Path.GetFullPath(outputPath);
        var reference = Path.Combine(server, "..", "BaseProject");
        if (!File.Exists(Path.Combine(server, "CodeGenerator.Api.csproj")) || !Directory.Exists(reference))
            throw new ArgumentException("Expected the current Code Generator Server directory and AR02 reference.");
        if (Directory.Exists(output) || File.Exists(output) || output.StartsWith(server + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Choose a new output directory outside Server; never a real target workspace.");
        var snapshot = JsonSerializer.Deserialize<AppGenerationSnapshot>(await File.ReadAllTextAsync(fixturePath))
            ?? throw new InvalidOperationException("Missing fixture snapshot.");
        var pageId = snapshot.Layout.Document.AppPages.Single().PageID;
        if (snapshot.Layout.Document.Revisions.GetValueOrDefault(pageId.ToString()) != "offline-reverse-fixture-not-db-revision")
            throw new InvalidOperationException("Only test-only reverse fixture snapshots are accepted.");
        var model = GenerationMetadataBuilder.Build(snapshot, pageId);
        // Actual model assertions for the source-backed fixtures. Invalid settings must
        // remain blocked, even when a valid adapter/EmptyValue is also present.
        foreach (var column in snapshot.Layout.Columns.Where(c => c.ValidationSettingsJson is not null || c.ValueAdapterKey is not null))
        {
            var field = model.Fields.Single(f => f.ColumnId == column.ColumnId);
            if (!field.FormCandidate || field.FormSchema is null)
                throw new InvalidOperationException("Expected supported fixture control: " + column.ColumnName);
            if (column.ValidationSettingsJson?.Contains("\"EmptyValue\"",StringComparison.Ordinal)==true && (!field.FormSchema.ContainsKey("EmptyValue") || field.FormSchema["EmptyValue"] is not null))
                throw new InvalidOperationException("Expected explicit null empty value: " + column.ColumnName);
            if (column.ValueAdapterKey == "NullableNumericOption" && (field.ValueAdapterKey != column.ValueAdapterKey || field.TypeScriptType != "number | null" || field.CSharpType != "int"))
                throw new InvalidOperationException("Numeric form adapter must not weaken SQL NOT NULL: " + column.ColumnName);
            var saved = column.ValidationSettingsJson;
            try
            {
                foreach (var bad in new[] { "{\"EmptyValue\":0}", "{\"EmptyValue\":null,\"Unknown\":true}", "{\"EmptyValue\":null,\"EmptyValue\":null}", "not-json" })
                {
                    column.ValidationSettingsJson = bad;
                    if (IsCandidate(snapshot,pageId,column.ColumnId))
                        throw new InvalidOperationException("Unexpected unsupported validation settings accepted.");
                }
            }
            finally { column.ValidationSettingsJson = saved; }
            if (column.ValueAdapterKey is not null)
            {
                var adapter = column.ValueAdapterKey;
                try
                {
                    column.ValueAdapterKey = "UnknownAdapter";
                    if (IsCandidate(snapshot,pageId,column.ColumnId))
                        throw new InvalidOperationException("Unexpected unregistered adapter accepted.");
                }
                finally { column.ValueAdapterKey = adapter; }
            }
        }
        var files = await new ModuleCodeGenerator(server).RenderAsync(model);
        if (files.Count != 23) throw new InvalidOperationException("Expected all 23 individual output candidates.");
        if (model.EntityName == "Skill" && model.Fields.Any(f => f.StringArray is not null))
        {
            var again = await new ModuleCodeGenerator(server).RenderAsync(model);
            if (!files.Select(f => (f.RelativePath, f.Content)).SequenceEqual(again.Select(f => (f.RelativePath, f.Content))))
                throw new InvalidOperationException("Skill candidate generation must be deterministic.");
            SkillArrayChecks.Run(server, files);
        }
        Directory.CreateDirectory(output);
        var rows = new List<object>();
        static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        foreach (var file in files)
        {
            var target = Path.Combine(output, "generated", file.RelativePath);
            var original = Path.Combine(reference, file.RelativePath);
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            var bytes = Encoding.UTF8.GetBytes(file.Content);
            await File.WriteAllBytesAsync(target, bytes);
            var originalBytes = File.Exists(original) ? await File.ReadAllBytesAsync(original) : null;
            if (originalBytes is not null)
            {
                var copy = Path.Combine(output, "reference", file.RelativePath);
                Directory.CreateDirectory(Path.GetDirectoryName(copy)!);
                await File.WriteAllBytesAsync(copy, originalBytes);
            }
            rows.Add(new { file.TemplateId, file.RelativePath, Status = originalBytes is null ? "MissingReference" : bytes.SequenceEqual(originalBytes) ? "Identical" : "Different", GeneratedSha256 = Hash(bytes), ReferenceSha256 = originalBytes is null ? null : Hash(originalBytes) });
        }
        var form = files.Single(f => f.TemplateId == "R05");
        var expected = model.FormLayout.Sections.SelectMany(s => s.Controls).Select(c => model.Fields.Single(f => f.ColumnId == c.ColumnId).WireName).ToArray();
        var generatedControls = Regex.Matches(form.Content, "fieldName=\\{\\\"([^\\\"]+)\\\"\\}").Select(m => m.Groups[1].Value).ToArray();
        var originalForm = await File.ReadAllTextAsync(Path.Combine(reference, form.RelativePath));
        var referenceControls = Regex.Matches(originalForm, "fieldName=\"([^\"]+)\"").Select(m => m.Groups[1].Value).ToArray();
        var adapterFields = model.Fields.Where(f => f.ValueAdapterKey == "NullableNumericOption").ToArray();
        var adapterCheck = adapterFields.Length == 0 ||
            adapterFields.All(f => files.Single(x => x.TemplateId == "R04").Content.Contains(f.WireName + ": numericOptionAdapter")) &&
            files.Single(x => x.TemplateId == "R07").Content.Contains("fieldAdapters={") &&
            files.Single(x => x.TemplateId == "R09").Content.Contains("fieldAdapters:") &&
            (adapterFields.Any(f=>f.WritePolicy?.Parent is null)?files.Single(x=>x.TemplateId=="B05").Content.Contains("Repository write preview blocked"):files.Single(x=>x.TemplateId=="B05").Content.Contains("ValidateReferencesAsync"));
        var result = new { PageId = pageId, model.ModuleKey, ExpectedFormFields = expected, ReferenceFormFields = referenceControls, GeneratedFormFields = generatedControls, MissingFormFields = referenceControls.Except(generatedControls).ToArray(), ReferenceOrderMatches = referenceControls.SequenceEqual(generatedControls), AdapterConnectivityAndWriteGate = adapterCheck, model.ReviewNotes, Files = rows };
        await File.WriteAllTextAsync(Path.Combine(output, "comparison.json"), JsonSerializer.Serialize(result, new JsonSerializerOptions { WriteIndented = true }));
        Console.WriteLine($"Rendered {files.Count} individual candidates. Comparison: {Path.Combine(output, "comparison.json")}");
        if (!expected.SequenceEqual(referenceControls) || !referenceControls.SequenceEqual(generatedControls) || !adapterCheck)
            throw new InvalidOperationException("Reference form order or numeric adapter connectivity differs. See comparison.json.");
    }
}
