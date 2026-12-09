using CodeGenerator.Api.CodeGeneration.Output;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using System.Runtime.Loader;

// Native fixture: actual Scriban outputs + unchanged AR02 shared implementations.
// No SQL or HTTP server and no B05/B07 implementation required.
internal static class BackendInputChecks
{
    internal static void Run(string server, IReadOnlyList<GeneratedFile> output, bool versioned, bool nonliteral = false)
    {
        var host = Path.Combine(TestReferenceRoots.Reference(), "server", "ptsOffice.Api");
        var parse = new CSharpParseOptions(LanguageVersion.CSharp12);
        var trees = output.Where(f => f.TemplateId is "B02" or "B03" or "B08" or "B09")
            .Select(f => CSharpSyntaxTree.ParseText(f.Content, parse)).ToList();
        foreach (var path in new[] { "Shared/Application/FieldChange.cs", "Shared/Application/ApplicationFailure.cs",
            "Shared/Application/MasterDataInputs.cs", "Infrastructure/Http/Validation/MasterDataJsonReader.cs",
            "Infrastructure/Text/RichTextSanitizer.cs" })
            trees.Add(CSharpSyntaxTree.ParseText(File.ReadAllText(Path.Combine(host, path)), parse));
        trees.Add(CSharpSyntaxTree.ParseText("global using System; global using System.Collections.Generic; global using System.Linq;", parse));
        var versionProbe = versioned ? "Check(Patch(\"{\\\"revisionToken\\\":\\\"captured\\\"}\").ExpectedRowVersion == \"captured\", \"registered revision key\"); Check(Patch(\"{\\\"revisionToken\\\":0}\").ExpectedRowVersion is null, \"invalid token deferred\"); Check(Create(\"{\\\"name\\\":\\\"Ada\\\",\\\"revisionToken\\\":\\\"x\\\"}\").StructureIssue is not null, \"create rejects revision\");" : "Check(Patch(\"{\\\"revisionToken\\\":\\\"x\\\"}\").StructureIssue is not null, \"no invented concurrency field\");";
        var defaultProbe = nonliteral ? "Fails(() => InputProbeWriteRules.Create(Create(\"{\\\"name\\\":\\\"Ada\\\"}\")), \"isActive\");" : "Check(InputProbeWriteRules.Create(Create(\"{\\\"name\\\":\\\"Ada\\\"}\")).IsActive, \"registered default applies only if absent\");";
        var harness = $$"""
            using System.Text.Json;
            using ptsOffice.Api.Modules.Inputprobes;
            using ptsOffice.Api.Shared.Application;
            public static class NativeInputProbe
            {
                static JsonElement Json(string text) { using var doc = JsonDocument.Parse(text); return doc.RootElement.Clone(); }
                static CreateInputProbeCommand Create(string text) => InputProbeHttpRequestReader.Create(Json(text));
                static PatchInputProbeCommand Patch(string text) => InputProbeHttpRequestReader.Patch(Json(text));
                static void Check(bool value, string message) { if (!value) throw new InvalidOperationException(message); }
                static void Fails(Action action, string field)
                {
                    try { action(); } catch (ApplicationFailure failure) { Check(failure.Fields?.ContainsKey(field) == true, "expected field " + field); return; }
                    throw new InvalidOperationException("expected rejection " + field);
                }
                public static void Run()
                {
                    var current = new InputProbeDto { RecordId = 15, Name = "Ada", Description = "one", IsActive = true, Quantity = 2 };
                    var parsed = Patch("{\"isActive\":false,\"quantity\":0,\"description\":null}");
                    Check(parsed.IsActive.IsSpecified && parsed.IsActive.Value == false && parsed.Quantity.IsSpecified && parsed.Quantity.Value == 0 && parsed.Description.IsSpecified && parsed.Description.Value is null && !parsed.Name.IsSpecified, "presence of null false zero; omitted key");
                    var merged = InputProbeWriteRules.Patch(current, parsed);
                    Check(merged.Name == "Ada" && !merged.IsActive && merged.Quantity == 0 && merged.Description is null, "PATCH merges only supplied values");
                    Check(InputProbeWriteRules.Patch(current, Patch("{}")).Quantity == 2, "empty patch preserves current");
                    Check(InputProbeWriteRules.Patch(current, Patch("{\"quantity\":null}")).Quantity is null, "nullable numeric explicit null");
                    var created = InputProbeWriteRules.Create(Create("{\"name\":\" Ada \",\"isActive\":false,\"quantity\":0}"));
                    Check(created.Name == "Ada" && !created.IsActive && created.Quantity == 0 && created.Description is null, "create normalization and supplied false/zero");
                    {{defaultProbe}}
                    Fails(() => InputProbeWriteRules.Create(Create("{\"name\":\"   \",\"isActive\":true}")), "name");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"name\":\"longer\"}")), "name");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"name\":null}")), "name");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"isActive\":null}")), "isActive");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"isActive\":0}")), "isActive");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"quantity\":\"0\"}")), "quantity");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"quantity\":32768}")), "quantity");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"quantity\":11}")), "quantity");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"description\":\"invalid\"}")), "description");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"name\":\"Ada\",\"name\":\"Bob\"}")), "name");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"Name\":\"Bob\"}")), "Name");
                    Fails(() => InputProbeWriteRules.Patch(current, Patch("{\"recordId\":20}")), "recordId");
                    Check(!Patch("[]").IsObject && Patch("[]").StructureIssue is not null, "nonobject deferred");
                    {{versionProbe}}
                }
            }
            """;
        trees.Add(CSharpSyntaxTree.ParseText(harness, parse));
        var references = ((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")!).Split(Path.PathSeparator).Select(path => MetadataReference.CreateFromFile(path));
        var compilation = CSharpCompilation.Create("NativeInputProbe_" + Guid.NewGuid().ToString("N"), trees, references,
            new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary, nullableContextOptions: NullableContextOptions.Enable));
        using var stream = new MemoryStream();
        var result = compilation.Emit(stream);
        if (!result.Success) throw new InvalidOperationException(string.Join("\n", result.Diagnostics.Where(d => d.Severity == DiagnosticSeverity.Error)));
        stream.Position = 0;
        var context = new AssemblyLoadContext("InputProbe", isCollectible: true);
        try { context.LoadFromStream(stream).GetType("NativeInputProbe")!.GetMethod("Run")!.Invoke(null, null); }
        finally { context.Unload(); }
        Console.WriteLine($"PASS actual backend input templates, versioned={versioned}, nonliteral={nonliteral}");
    }
}
