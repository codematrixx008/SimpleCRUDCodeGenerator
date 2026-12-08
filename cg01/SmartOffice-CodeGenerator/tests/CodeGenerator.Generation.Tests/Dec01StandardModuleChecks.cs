using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Templating;

/// <summary>Independent source review, not persisted Designer metadata or a runtime deployment.</summary>
internal static class Dec01StandardModuleChecks
{
    public static void Run(string root)
    {
        var entities = JsonSerializer.Deserialize<SimpleModuleSpecification[]>(File.ReadAllText(
            Path.Combine(root, "tests/fixtures/dec01-standard/modules.json")), new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
        var server = Path.Combine(root, "Server");
        var engine = new ScribanTemplateEngine(new TemplateRepository(server));
        var baseline = new BaselineSourceReader(Path.Combine(root, "baseline/SmartOffice_Latest_20261130.zip"));
        var forms = new FormSchemaRenderer(engine, baseline);
        var sql = new SqlGenerationRenderer(engine);
        var skeleton = Path.Combine(server, "Templates/SmartOffice/Skeleton/HRMS-Dec01/files");
        var basePaths = Directory.GetFiles(skeleton, "*", SearchOption.AllDirectories)
            .Select(p => Path.GetRelativePath(skeleton, p).Replace('\\', '/')).ToArray();
        // Include Department's 29-path review inventory in the collision domain even
        // when the clean Base does not yet contain all Department CRUD files.
        var reserved = basePaths.Concat(DepartmentPaths(root)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        SimpleModuleProjectOutput Build(SimpleModuleSpecification[] specs, IEnumerable<string>? paths = null) =>
            SimpleModuleProjectService.Build(specs, "standardfixture", engine, forms, sql, paths ?? reserved,
                "Dec01StandardFixture", dec01StandardReview: true);
        var first = Build([entities[0]]);
        var both = Build(entities);
        var repeated = Build(entities);
        if (first.Files.Count != 26 || both.Files.Count != 51 || both.Plan.Count != both.Files.Count ||
            !both.ModuleOrder.SequenceEqual(entities.Select(e => e.Name)) ||
            !both.Files.OrderBy(p => p.Key).SequenceEqual(repeated.Files.OrderBy(p => p.Key)))
            throw new Exception("Unexpected or nondeterministic standard module inventory.");
        foreach (var entity in entities)
        {
            var name = entity.Name;
            var moduleFiles = both.Files.Where(p => p.Key.Contains("/" + name.ToLowerInvariant() + "/", StringComparison.Ordinal) ||
                p.Key.Contains("/Modules/" + entity.TableName + "/", StringComparison.Ordinal) || p.Key.EndsWith("/" + entity.TableName + ".sql", StringComparison.Ordinal)).ToArray();
            if (moduleFiles.Length != 25 || moduleFiles.Any(p => p.Value.Contains("Department", StringComparison.Ordinal) || p.Value.Contains("/options", StringComparison.Ordinal) || p.Value.Contains("OptionsRequest", StringComparison.Ordinal)))
                throw new Exception("Independent module contains unexpected artifacts or retired dependencies.");
            string FileEnding(string suffix) => moduleFiles.Single(p => p.Key.EndsWith(suffix, StringComparison.Ordinal)).Value;
            Require(FileEnding("Model.ts"), "rowVersion: string", "Partial<" + name + "FormValues>");
            Require(FileEnding("DetailPage.ts"), "rowVersion: record.rowVersion");
            Require(FileEnding("ids.ts"), $"{entity.ReviewIdentity!.ListTabId}", $"{entity.ReviewIdentity.DetailTabId}");
            Require(FileEnding("DetailForm.tsx"), $"appSectionId={{{entity.ReviewIdentity.SectionId}}}", $"layoutId={{{entity.ReviewIdentity.SectionLayoutId}}}");
            Require(FileEnding("module.ts"), "crudListToolbarActions", "crudDetailToolbarActions");
            Require(FileEnding("/" + name + "Repository.cs"), "dbo.[" + entity.TableName + "]", "UPDLOCK", "INSERTED.RowVersion", "WHERE Id=@Id");
            Require(FileEnding("/" + name + "Service.cs"), "ExpectedRowVersion", "ROW_VERSION_CONFLICT", "current.RowVersion");
            Require(FileEnding(".sql"), "RowVersion ROWVERSION NOT NULL");
            foreach (var field in entity.Fields)
            {
                Require(FileEnding("Model.ts"), field.FieldName + ":");
                Require(FileEnding(".schema.ts"), field.FieldName);
                Require(FileEnding("DetailForm.tsx"), field.FieldName);
                Require(FileEnding("/" + name + "Repository.cs"), "[" + field.PhysicalName + "]");
                Require(FileEnding(".sql"), field.SqlDefinition);
            }
        }
        // No production registry is changed. Verify output paths also avoid case-only collisions.
        Reject(() => Build([entities[0] with { ReviewIdentity = null }]), "SIMPLE_MASTER_DATA_CONTRACT");
        Reject(() => Build([entities[0], entities[0]]), "SIMPLE_MASTER_DATA_CONTRACT");
        Reject(() => Build(entities, reserved.Append(first.Files.Keys.First().ToUpperInvariant())), "ARTIFACT_COLLISION");
        var unsupported = entities[0] with { Fields = [.. entities[0].Fields, new(99414, "ParentId", "parentId", "integer", "DRP", true, "Unknown", null, "ParentId INT NULL")] };
        Reject(() => Build([unsupported]), "SIMPLE_MASTER_DATA_CONTRACT");
        var destination = Environment.GetEnvironmentVariable("SMARTOFFICE_DEC01_STANDARD_OUTPUT");
        if (!string.IsNullOrWhiteSpace(destination))
        {
            if (Directory.Exists(destination) || File.Exists(destination)) throw new Exception("Review output must be a new path.");
            Directory.CreateDirectory(destination);
            foreach (var file in both.Files)
            {
                CodeGenerator.Api.Generation.Registry.ArtifactRegistry.ValidatePath(file.Key);
                var path = Path.Combine(destination, file.Key.Replace('/', Path.DirectorySeparatorChar));
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                File.WriteAllText(path, file.Value, new System.Text.UTF8Encoding(false));
            }
        }
        Console.WriteLine("PASS: independent Dec01 text master-data review, 26/51 artifacts, deterministic rendering, RowVersion, retired Options exclusion, dependency closure and collisions.");
    }

    private static IEnumerable<string> DepartmentPaths(string root)
    {
        using var zip = System.IO.Compression.ZipFile.OpenRead(Path.Combine(root, "baseline/dec01/SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip"));
        const string prefix = "BTS_Office_Employee/";
        return zip.Entries.Where(e => e.FullName.StartsWith(prefix + "client/src/modules/departments/", StringComparison.Ordinal) ||
            e.FullName.StartsWith(prefix + "server/ptsOffice.Api/Modules/Departments/", StringComparison.Ordinal))
            .Where(e => !string.IsNullOrEmpty(e.Name)).Select(e => e.FullName[prefix.Length..]).ToArray();
    }
    private static void Require(string content, params string[] tokens)
    {
        if (tokens.Any(token => !content.Contains(token, StringComparison.Ordinal))) throw new Exception("Missing token: " + string.Join(", ", tokens));
    }
    private static void Reject(Action action, string code)
    {
        try { action(); }
        catch (GenerationException e) when (e.Code == code) { return; }
        throw new Exception("Expected " + code);
    }
}
