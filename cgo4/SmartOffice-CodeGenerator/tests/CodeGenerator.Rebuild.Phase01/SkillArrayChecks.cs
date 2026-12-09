using CodeGenerator.Api.CodeGeneration.Output;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using System.Runtime.Loader;

// Test-only fixture, not a production generation path. Compiles actual rendered outputs.
internal static class SkillArrayChecks
{
    internal static void Run(string server, IReadOnlyList<GeneratedFile> output)
    {
        var host = Path.Combine(TestReferenceRoots.Reference(), "server", "ptsOffice.Api");
        var parse = new CSharpParseOptions(LanguageVersion.CSharp12);
        var trees = output.Where(f => f.TemplateId is "B02" or "B03" or "B08" or "B09")
            .Select(f => CSharpSyntaxTree.ParseText(f.Content, parse)).ToList();
        foreach (var path in new[] { "Shared/Application/FieldChange.cs", "Shared/Application/ApplicationFailure.cs",
            "Shared/Application/MasterDataInputs.cs", "Infrastructure/Http/Validation/MasterDataJsonReader.cs", "Infrastructure/Text/RichTextSanitizer.cs" })
            trees.Add(CSharpSyntaxTree.ParseText(File.ReadAllText(Path.Combine(host, path)), parse));
        trees.Add(CSharpSyntaxTree.ParseText("global using System; global using System.Collections.Generic; global using System.Linq;", parse));
        trees.Add(CSharpSyntaxTree.ParseText("""
            using System.Text.Json;
            using ptsOffice.Api.Modules.Skills;
            using ptsOffice.Api.Shared.Application;
            public static class SkillProbe
            {
                static JsonElement Json(string text) { using var doc = JsonDocument.Parse(text); return doc.RootElement.Clone(); }
                static SkillWrite Create(string text) => SkillWriteRules.Create(SkillHttpRequestReader.Create(Json(text)));
                static SkillWrite Patch(SkillDto current, string text) => SkillWriteRules.Patch(current, SkillHttpRequestReader.Patch(Json(text)));
                static void Check(bool value, string message) { if (!value) throw new InvalidOperationException(message); }
                public static void Run()
                {
                    var current = new SkillDto { Id = 1, Code = "DEV", Name = "Development", IsActive = true, ApplicationAreasJson = "[ \"web\", \"desktop\" ]" };
                    Check(current.ApplicationAreas.SequenceEqual(new[] { "web", "desktop" }), "physical to logical DTO");
                    using var dto = JsonDocument.Parse(JsonSerializer.Serialize(current));
                    Check(dto.RootElement.GetProperty("applicationAreas").ValueKind == JsonValueKind.Array && !dto.RootElement.TryGetProperty("ApplicationAreasJson", out _), "wire array, storage hidden");
                    Check(Create("{\"code\":\"DEV\",\"name\":\"Development\"}").ApplicationAreasJson == "[]", "omitted create");
                    Check(Patch(current, "{}").ApplicationAreasJson == current.ApplicationAreasJson, "omitted patch byte preservation");
                    Check(Patch(current, "{\"applicationAreas\":[]}").ApplicationAreasJson == "[]", "empty clears");
                    Check(Patch(current, "{\"applicationAreas\":[\"web\",\"desktop\"]}").ApplicationAreasJson == "[\"desktop\",\"web\"]", "canonical ordering");
                    Check(Patch(current, "{\"applicationAreas\":[\"web\",\"desktop\",\"mobile\",\"data\",\"operations\"]}").ApplicationAreasJson == "[\"data\",\"desktop\",\"mobile\",\"operations\",\"web\"]", "maximum valid selection");
                    foreach (var token in new[] { "null", "\"web\"", "{}", "[null]", "[1]", "[\"Web\"]", "[\"unknown\"]", "[\"web\",\"web\"]", "[\"web\",\"desktop\",\"mobile\",\"data\",\"operations\",\"web\"]" })
                    {
                        try { Patch(current, "{\"applicationAreas\":" + token + "}"); }
                        catch (ApplicationFailure failure) { Check(failure.Fields?.ContainsKey("applicationAreas") == true, token); continue; }
                        throw new InvalidOperationException("Expected invalid array: " + token);
                    }
                }
            }
            """, parse));
        var references = ((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")!).Split(Path.PathSeparator).Select(path => MetadataReference.CreateFromFile(path));
        var compilation = CSharpCompilation.Create("SkillProbe_" + Guid.NewGuid().ToString("N"), trees, references,
            new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary, nullableContextOptions: NullableContextOptions.Enable));
        using var stream = new MemoryStream();
        var result = compilation.Emit(stream);
        if (!result.Success) throw new InvalidOperationException(string.Join("\n", result.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error)));
        stream.Position = 0;
        var context = new AssemblyLoadContext("SkillProbe", isCollectible: true);
        try { context.LoadFromStream(stream).GetType("SkillProbe")!.GetMethod("Run")!.Invoke(null, null); }
        finally { context.Unload(); }
        Console.WriteLine("PASS actual Skill backend collection outputs");
    }
}
