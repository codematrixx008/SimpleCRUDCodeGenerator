using System.Text.Json;
using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Models;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

// Actual renderer fixture. Run natively before opening the publication gate.
internal static class ModuleSharedBackendChecks
{
    internal static async Task RunAsync(string root)
    {
        static void Require(bool value, string name) { if (!value) throw new InvalidOperationException(name); }
        var fixture = JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root, "tests/fixtures/ar02-reverse/departments.json")))!;
        var identity = new ModuleIdentity(101, fixture.Table.TableId, "departmentVariant", "DepartmentVariant", false, true,
            JsonSerializer.Serialize(new ModuleWritePolicy(1, [83802,83803,83804,83805], [83802,83803,83805,83807], [83802,83803])), new byte[8]);
        fixture = fixture with { CrudModules = [identity] };
        var contract = GenerationMetadataBuilder.BuildSharedBackend(fixture, identity.CrudModuleID);
        Require(contract.EntityName == "DepartmentVariant" && contract.SqlTableName == fixture.Table.TableName, "module symbol and SQL table identities must differ safely");
        Require(contract.Fields.Where(f => f.FormCandidate).Select(f => f.ColumnId).SequenceEqual(new[] {83802,83803,83804,83805,83807}), "reviewed union of writable fields");
        Require(contract.Fields.All(f => !f.VisibleFormControl) && contract.FormLayout.Sections.Length == 0, "backend must not inherit Page controls");
        var generator = new ModuleCodeGenerator(Path.Combine(root, "Server"));
        var first = (await generator.RenderSharedBackendAsync(fixture, identity.CrudModuleID)).ToArray();
        var doc = fixture.Layout.Document;
        // Delete presentation geometry and change Page identity. The backend renderer does not read either.
        var other = fixture with { Layout = fixture.Layout with { Document = doc with { AppPages = doc.AppPages.Select(p => p with { PageKey = "otherPage", PageID = p.PageID + 100 }).ToArray(), AppLayoutMappings = [] } } };
        var second = (await generator.RenderSharedBackendAsync(other, identity.CrudModuleID)).ToArray();
        Require(first.SequenceEqual(second), "backend files must be identical across independent presentation layouts");
        Require(first.Length == 9 && first.Select(f => f.TemplateId).Distinct().Count() == 9, "one complete backend inventory");
        foreach (var file in first)
        {
            Require(file.RelativePath.Contains("/DepartmentVariant/", StringComparison.Ordinal), "shared module namespace path");
            var errors = CSharpSyntaxTree.ParseText(file.Content, new CSharpParseOptions(LanguageVersion.CSharp12)).GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error).ToArray();
            Require(errors.Length == 0, file.RelativePath + ": " + string.Join("; ", errors.Select(d => d.ToString())));
        }
        var request = first.Single(f => f.TemplateId == "B09").Content;
        var rules = first.Single(f => f.TemplateId == "B08").Content;
        var repo = first.Single(f => f.TemplateId == "B05").Content;
        Require(request.Contains("CreateFields = [\"name\", \"code\", \"cityName\", \"isActive\"]") && request.Contains("PatchFields = [\"name\", \"code\", \"isActive\", \"category\", \"rowVersion\"]"), "operation-specific wire allowlists");
        Require(request.Contains("SpecifiedColumnIds =") && !request.Contains("if (!field83805.IsSpecified)"), "omitted insert default remains omitted");
        Require(rules.Contains("patch is null && !request.SpecifiedColumnIds.Contains(83802)") && rules.Contains("current.CityName"), "presence validation and locked-value merge");
        Require(repo.Contains("[dbo].[Department]") && !repo.Contains("[dbo].[DepartmentVariant]"), "physical table SQL identity");
        Require(repo.Contains("supplied.Contains(83807)) assignments.Add") && !repo.Contains("supplied.Contains(83804)) assignments.Add") && System.Text.RegularExpressions.Regex.IsMatch(repo, @"supplied\.Contains\(83804\)\)\s*\{\s*columns\.Add") && !System.Text.RegularExpressions.Regex.IsMatch(repo, @"supplied\.Contains\(83807\)\)\s*\{\s*columns\.Add"), "create and patch assignment separation");
        Require(repo.Contains("DEFAULT VALUES") && repo.Contains("supplied.Length == 0") && repo.Contains("UPDLOCK"), "database defaults, no-op update and locking");
        Console.WriteLine("PASS native shared backend rendering, C# syntax, Page independence and presence-aware SQL source; database execution still separate");
    }
}
