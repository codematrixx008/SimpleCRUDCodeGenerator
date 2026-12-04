using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Templating;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models;
using System.Text.Json;

/// <summary>Test-only POS vocabulary. Does not register or generate production POS modules.</summary>
internal static class P14GenericFixtureChecks
{
    public static void Run(string root)
    {
        var target = new TargetModuleContract(9900, "client/src/modules/posfixture/config/posFixture.schema.ts",
            "PosFixtureFormValues", "../model/PosFixtureModel", "posFixtureSchema", "posFixtureFields", null,
            ["categoryId", "productId", "customerId"], ["fixtureCategories", "fixtureProducts", "fixtureCustomers"], [], []);
        var columns = new[]
        {
            Field(99001, "CategoryId", "categoryId", "fixtureCategories"),
            Field(99002, "ProductId", "productId", "fixtureProducts", "{\"categoryId\":\"categoryId\"}"),
            Field(99003, "CustomerId", "customerId", "fixtureCustomers")
        };
        var resolver = new FormFieldResolver();
        var validator = new FormSchemaValidator();
        FormSchemaGenerationModel Resolve() => new(target, columns.Select((column, index) =>
            resolver.Resolve(column, index, target, columns.ToDictionary(c => c.ColumnId))).ToArray());
        validator.ValidateTarget(target);
        var schema = Resolve();
        validator.Validate(schema);
        if (schema.Fields[1].Properties.Single(p => p.Name == "OptionDependsOn").Value is not TsObject dependency ||
            dependency.Properties.Single().Value is not TsString { Value: "categoryId" })
            throw new Exception("Dependent product source binding was lost.");
        var engine = new ScribanTemplateEngine(new TemplateRepository(Path.Combine(root, "Server")));
        var baseline = new BaselineSourceReader(Directory.GetFiles(Path.Combine(root, "baseline"), "*.zip").Single());
        var formRenderer = new FormSchemaRenderer(engine, baseline);
        var code = formRenderer.Render(schema);
        if (!code.Contains("fixtureProducts", StringComparison.Ordinal) || !code.Contains("OptionDependsOn", StringComparison.Ordinal) ||
            code != formRenderer.Render(schema))
            throw new Exception("POS fixture schema rendering or determinism failed.");
        var sqlRenderer = new SqlGenerationRenderer(engine);
        var fixtureTable = new SqlGenerationModel("posfixture", "FixtureProducts", 9900, 1900, "999_FixtureProducts.sql",
            ["Id INT NOT NULL PRIMARY KEY", "CategoryId INT NOT NULL", "CustomerId INT NULL"], [], 3,
            "FixtureGrid", "FixtureOptions", "FixtureProducts");
        var ddl = sqlRenderer.RenderTable(fixtureTable, CancellationToken.None);
        SqlReviewSourceValidator.Validate("database/Review/FixtureProducts.sql", ddl, CancellationToken.None);
        if (!ddl.Contains("FixtureProducts", StringComparison.Ordinal) || ddl != sqlRenderer.RenderTable(fixtureTable, CancellationToken.None))
            throw new Exception("Test-only SQL fixture rendering failed.");
        CheckThreeEntityFixture(root, engine, formRenderer, sqlRenderer);
        columns[0].OptionDependsOnJson = "{\"productId\":\"productId\"}";
        Reject(() => validator.Validate(Resolve()), "DEPENDENCY_CYCLE");
        columns[0].OptionDependsOnJson = null;
        columns[1].SourceKey = "unregisteredSource";
        Reject(() => validator.Validate(Resolve()), "FIELD_CONFIGURATION");
        Console.WriteLine("PASS P14 test-only POS schema/DDL rendering and field resolver: category/product/customer source binding, missing source and dependency cycle rejection.");
    }

    private static void CheckThreeEntityFixture(string root, ITemplateEngine engine, FormSchemaRenderer forms, SqlGenerationRenderer sql)
    {
        var entities = JsonSerializer.Deserialize<SimpleModuleSpecification[]>(File.ReadAllText(Path.Combine(root, "tests/fixtures/workspace/pos-project.json")),
            new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
        var skeleton = Path.Combine(root, "Server/Templates/SmartOffice/Skeleton/files");
        var paths = Directory.EnumerateFiles(skeleton, "*", SearchOption.AllDirectories)
            .Select(p => Path.GetRelativePath(skeleton, p).Replace('\\', '/')).ToArray();
        var project = SimpleModuleProjectService.Build(entities, "posfixture", engine, forms, sql, paths);
        var outputs = project.Files;
        var ordered = project.ModuleOrder.ToList();
        Reject(() => SimpleModuleProjectService.Build([entities[0], entities[0]], "posfixture", engine, forms, sql, paths), "SIMPLE_MASTER_DATA_CONTRACT");
        if (outputs.Count != 87 || ordered.IndexOf("Category") >= ordered.IndexOf("Product") ||
            !outputs.Values.Any(text => text.Contains("OptionDependsOn", StringComparison.Ordinal)))
            throw new Exception("Incomplete three-entity fixture output.");
        var destination = Environment.GetEnvironmentVariable("SMARTOFFICE_P14_FIXTURE_OUTPUT");
        if (!string.IsNullOrWhiteSpace(destination))
        {
            if (Directory.Exists(destination) || File.Exists(destination)) throw new Exception("Fixture output must be a new path.");
            Directory.CreateDirectory(destination);
            foreach (var file in outputs)
            {
                ArtifactRegistry.ValidatePath(file.Key);
                var path = Path.Combine(destination, file.Key.Replace('/', Path.DirectorySeparatorChar));
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                File.WriteAllText(path, file.Value, new System.Text.UTF8Encoding(false));
            }
        }
        Console.WriteLine("PASS: three synthetic entities rendered through shared client, API, model, schema and SQL renderers; planned file dependency closure checked (87 artifacts).");
    }

    private static AppColumn Field(int id, string physicalName, string fieldName, string source, string? dependsOn = null) => new()
    {
        TableId = 9900, ColumnId = id, ColumnName = physicalName, FieldName = fieldName, ColumnHeader = physicalName,
        DataType = "integer", ControlType = "DRP", ValueKind = "integer", IncludedInForm = true, SourceKey = source,
        OptionDependsOnJson = dependsOn
    };

    private static void Reject(Action action, string expected)
    {
        try { action(); }
        catch (GenerationException exception) when (exception.Code == expected) { return; }
        throw new Exception("Expected " + expected);
    }
}
