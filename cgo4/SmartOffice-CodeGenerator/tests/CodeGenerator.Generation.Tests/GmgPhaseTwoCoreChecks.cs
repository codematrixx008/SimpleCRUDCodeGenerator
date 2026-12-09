using System.Text.Json;
using System.IO.Compression;
using CodeGenerator.Api.Output.Writers;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Templating;

// Committed-shaped fixture test. Invokes the actual resolvers, planner and core render services,
// not SQL or a mock renderer. The full module and native target acceptance are separate gates.
internal static class GmgPhaseTwoCoreChecks
{
    private static void Require(bool condition, string message)
    {
        if (!condition) throw new Exception(message);
    }

    public static void Run(string root, string? outputRoot = null)
    {
        var server = Path.Combine(root, "Server");
        var templates = new TemplateRepository(server);
        var engine = new ScribanTemplateEngine(templates);
        var baseline = new BaselineSourceReader(Path.Combine(root, "baseline", BaselineSourceReader.ArchiveName));
        var targets = new TargetContractProvider(server);
        var registrations = new ReactListTargetProvider(server);
        var planner = new GenerationPlanner(server, registrations, targets, templates);
        var schemas = new FormSchemaResolver(targets, new FormFieldResolver());
        var schemaValidator = new FormSchemaValidator();
        var forms = new FormTsxResolver(schemas, schemaValidator, new FormTsxTargetProvider(server));
        var modelTargets = new TypeScriptModelTargetProvider(server);
        var models = new TypeScriptModelResolver(modelTargets);
        var physicalTargets = new SqlPhysicalContractProvider(server);
        var sqlService = new SqlGenerationService(new SqlGenerationResolver(registrations, models, physicalTargets), new SqlGenerationRenderer(engine), baseline);
        var additional = new ModuleArtifactService(new ReviewedArtifactCatalog(new TestEnvironment(server), registrations),
            new ReviewedModuleRenderer(engine), engine, baseline, new ModuleFieldContractResolver(modelTargets, models),
            registrations, modelTargets, physicalTargets);
        var lists = new ReactListResolver(registrations);
        var details = new ReactDetailResolver(models, registrations);
        var detailService = new ReactDetailGenerationService(new ReactDetailRenderer(engine), engine, baseline);
        var schemaService = new GenerationService(null!, schemas, schemaValidator, new FormSchemaRenderer(engine, baseline), engine, baseline, new GeneratedSourceValidator());
        var formService = new FormTsxGenerationService(null!, forms, new FormTsxRenderer(engine), engine, baseline);
        var modelService = new TypeScriptModelGenerationService(new TypeScriptModelRenderer(engine), engine, baseline);
        var listService = new ReactListGenerationService(new ReactListRenderer(engine), engine, baseline);

        var production = new ProjectGenerationService(null!, planner, registrations, schemas, schemaValidator,
            forms, models, lists, details, schemaService, formService, modelService, listService, detailService,
            baseline, additional, sqlService, null!, targets, new TestEnvironment(server));
        ProjectGenerationRequest Request(ModuleMetadataSnapshot fixture) => new(
            [new(fixture.Layout.Document.AppPages.Single().PageKey, fixture.Layout.Document.AppPages.Single().PageID, "fresh-fixture-revision")],
            ["ReactModule", "CSharpModule", "SqlModule"], IncludeRelocationDependencies: false);
        ProjectGenerationResult Execute(ModuleMetadataSnapshot fixture, ProjectGenerationRequest request, bool render) =>
            production.ExecuteAsync(request, render, default, null, committedFixture: fixture).GetAwaiter().GetResult();
        void Reject(ModuleMetadataSnapshot fixture, ProjectGenerationRequest request, string code)
        {
            try { _ = Execute(fixture, request, true); }
            catch (GenerationException ex) when (ex.Code == code) { return; }
            throw new Exception("Expected production generation rejection: " + code);
        }
        Dictionary<string, RenderedArtifact> Render(ModuleMetadataSnapshot fixture, string? evidenceName = null)
        {
            var request = Request(fixture);
            var planned = Execute(fixture, request, false);
            Require(planned.Artifacts.Count == 0, "Plan must not expose generated source");
            var preview = Execute(fixture, request with { ExpectedPlanFingerprint = planned.Plan.Fingerprint }, true);
            Require(preview.Plan.Fingerprint == planned.Plan.Fingerprint, "Production Plan and Preview fingerprint parity");
            var output = preview.Artifacts.ToArray();
            Require(output.Length == 25 && output.All(a => a.OriginalContent is null && a.OriginalHash is null), "Fourteen React, nine flat-contract C# and two canonical fresh SQL source artifacts");
            var selection = request.Modules.Single();
            var contract = ModuleContractResolver.Resolve(fixture, selection);
            Require(output.All(a => a.RelativePath.StartsWith($"client/src/modules/{selection.ModuleId}/", StringComparison.Ordinal) || a.RelativePath.StartsWith($"server/ptsOffice.Api/Modules/{contract.Registration.ServerModuleNamespace}/", StringComparison.Ordinal) || (a.RelativePath == $"database/Tables/{fixture.Table.TableName}.sql" || a.RelativePath == $"database/SeedData/900_{fixture.Table.TableName}_Metadata.sql")), "Module path isolation");
            // Exercise the same existing ZIP writer as the Download action, in memory only.
            var archiveBytes = new GeneratedProjectZipWriter(baseline).Create(preview, request.OutputMode);
            using var archive = new ZipArchive(new MemoryStream(archiveBytes), ZipArchiveMode.Read);
            foreach (var artifact in output)
                Require(archive.GetEntry(artifact.RelativePath) is not null, "Download source archive must include " + artifact.RelativePath);
            Reject(fixture, request with { ExpectedPlanFingerprint = "stale-fingerprint" }, "STALE_PLAN");
            // Optional test evidence exports actual production bytes for disposable target compilation.
            if (outputRoot is not null && evidenceName is not null)
            {
                var destination = Path.Combine(outputRoot, evidenceName);
                foreach (var artifact in output)
                {
                    var path = Path.Combine(destination, artifact.RelativePath);
                    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                    File.WriteAllText(path, artifact.Content);
                }
                File.WriteAllText(Path.Combine(destination, "artifacts.json"), JsonSerializer.Serialize(output,
                    new JsonSerializerOptions { WriteIndented = true }));
                File.WriteAllText(Path.Combine(destination, "metadata.json"), JsonSerializer.Serialize(fixture,
                    new JsonSerializerOptions { WriteIndented = true }));
            }
            return output.ToDictionary(a => a.ArtifactType);
        }

        ModuleMetadataSnapshot Fixture(string name, string module, int tableId, int pageId, int gridId)
        {
            var fixture = GmgPhaseOneChecks.Build(name, module, tableId, pageId, gridId);
            using var settings = JsonDocument.Parse("{\"LayoutUnits\":12}");
            using var empty = JsonDocument.Parse("{}");
            var document = fixture.Layout.Document with {
                AppLayoutMappings = fixture.Layout.Document.AppLayoutMappings.Select(row => row with { ClientKey = $"fixture-{row.LayoutID}" }).ToArray(),
                AppLayoutProperties = fixture.Layout.Document.AppLayoutMappings.Select(row => new DesignerLayoutProperty(row.LayoutID,
                    row.LayoutID == 1 ? settings.RootElement.Clone() : empty.RootElement.Clone())).ToArray()
            };
            var key = fixture.PhysicalColumns.Single(c => c.PrimaryKey);
            key.IdentitySeed = "1"; key.IdentityIncrement = "1";
            return fixture with { Layout = fixture.Layout with { Document = document }, Ddl = new(true, [new("PK_" + name, key.Name, true, true)]) };
        }

        var designation = Fixture("Designation", "designation", 9100, 2501, 1401);
        var grade = Fixture("Grade", "grade", 9200, 2502, 1402);
        grade.PhysicalColumns.Single(c => c.PrimaryKey).Name = "GradeKey";
        var gradeKey = grade.Layout.Columns.Single(c => c.ColumnId == grade.Table.PrimaryKeyColumnId);
        gradeKey.ColumnName = "GradeKey";
        gradeKey.FieldName = "gradeKey";
        grade = grade with { Ddl = new(true, [new("PK_Grade", "GradeKey", true, true)]) };
        Reject(designation, Request(designation) with { Modules = [Request(designation).Modules[0] with { ExpectedRevision = "stale" }] }, "STALE_REVISION");
        Reject(designation with { PhysicalSourceEligible = false }, Request(designation), "STANDARD_MODULE_CONTRACT");
        Reject(designation, Request(designation) with { OutputMode = "CompleteTargetProject", ArtifactTypes = ["ReactModule", "CSharpModule"] }, "STANDARD_RENDERERS_PENDING");
        // A number once used by the historical manual registry cannot reserve a new committed Page.
        var historicalPageNumber = Fixture("Designation", "designation", 9100, 1100, 1401);
        Require(Execute(historicalPageNumber, Request(historicalPageNumber), false).Plan.Artifacts.Count > 0,
            "New module generation does not require manual registration or avoid historical Page numbers");
        var first = Render(designation, "designation");
        var second = Render(grade, "grade");
        foreach (var module in new[] { (Name: "Designation", Output: first), (Name: "Grade", Output: second) })
        {
            Require(module.Output.ContainsKey("RepositoryInterface") && !module.Output.ContainsKey("QueriesInterface") &&
                !module.Output.ContainsKey("WriteRepositoryInterface"), "Exactly one flat primary repository artifact");
            var contract = module.Output["RepositoryInterface"].Content;
            Require(contract.Contains("interface I" + module.Name + "Repository") && !contract.Contains("OptionsAsync"), "Current typed repository contract without retired Options endpoint");
            Require(contract.IndexOf("GetAsync", StringComparison.Ordinal) < contract.IndexOf("LockAsync", StringComparison.Ordinal) &&
                contract.IndexOf("GetForUpdateAsync", StringComparison.Ordinal) > contract.IndexOf("LockAsync", StringComparison.Ordinal), "Read/write ordering retains coordinated transactional reads");
            Require(module.Output["Repository"].Content.Contains(": I" + module.Name + "Repository") &&
                module.Output["Controller"].Content.Contains("I" + module.Name + "Repository repository") &&
                module.Output["CSharpService"].Content.Contains("I" + module.Name + "Repository repository"), "Flat implementation and both consumers agree");
        }
        Require(first["Ids"].Content.Contains("designation: 250100") && second["Ids"].Content.Contains("grade: 250200"),
            "Navigation uses saved Parent Tab IDs independently of Page IDs");
        var invalidParent = designation with { Layout = designation.Layout with { Document = designation.Layout.Document with {
            AppTabs = designation.Layout.Document.AppTabs with { Tabs = designation.Layout.Document.AppTabs.Tabs.Select(tab => tab with { TabID = 1 }).ToArray() },
            AppLayoutMappings = designation.Layout.Document.AppLayoutMappings.Select(row => row.TabID == 250100 ? row with { TabID = 1 } : row).ToArray()
        } } };
        Reject(invalidParent, Request(invalidParent), "STANDARD_MODULE_CONTRACT");
        Require(first["TypeScriptModel"].Content.Contains("effectiveDate: string | null"), "Existing date mapping");
        Require(second["TypeScriptModel"].Content.Contains("gradeKey: number"), "Non-Id key in model");
        Require(second["DetailHook"].Content.Contains("record.gradeKey"), "Non-Id primary key in Detail hook");
        Require(second["DetailHook"].Content.Contains("saved.gradeKey"), "Non-Id saved identity");
        Require(second["ReactDetail"].Content.Contains("key={detail.data.gradeKey}"), "Non-Id primary key in Detail page");
        Require(first["FormTsx"].Content.Contains("BsDateInputControl"), "Existing BS date control");
        Require(first["ReactList"].Content.Contains("mode=\"gridId\""), "Existing GridId wrapper");
        Require(first["Requests"].Content.Contains("[StringLength(100)]"), "Physical text annotation");
        Require(first["HttpRequestReader"].Content.Contains("MasterDataJsonReader"), "Existing presence-aware JSON reader");
        Require(first["Repository"].Content.Contains("changes.Name.IsSpecified"), "Only supplied fields are written");
        Require(second["Repository"].Content.Contains("[GradeKey]"), "Non-Id physical repository key");
        Require(first["CSharpService"].Content.Contains("ROW_VERSION_CONFLICT"), "Existing concurrency handling");
        Require(first["SqlTable"].Content.Contains("[Id] INT IDENTITY(1,1) NOT NULL"), "Verified physical identity DDL");
        Require(first["TypeScriptModel"].Content.Contains("Partial<DesignationFormValues>"), "Sparse create model");
        Require(second.Values.All(a => !a.Content.Contains("Designation")), "Independent module identity");
        var unversioned = Fixture("Grade", "grade", 9200, 2502, 1402);
        unversioned = unversioned with { PhysicalColumns = unversioned.PhysicalColumns.Where(column => !column.RowVersion).ToArray() };
        var unversionedOutput = Render(unversioned, "grade-unversioned");
        Require(!unversionedOutput["DetailHook"].Content.Contains("context.expectedVersion") &&
            !unversionedOutput["CSharpService"].Content.Contains("ROW_VERSION_CONFLICT"), "Unversioned tables do not fabricate concurrency tokens");
        var softDeleted = Fixture("Grade", "grade", 9200, 2502, 1402);
        softDeleted.Table.SoftDeleteColumnName = "IsDeleted";
        softDeleted = softDeleted with {
            Layout = softDeleted.Layout with { Columns = [..softDeleted.Layout.Columns, new AppColumn {
                TableId = 9200, ColumnId = 92004, ColumnName = "IsDeleted", FieldName = "isDeleted", DataType = "boolean", ControlType = "CHK", IsHidden = true
            }] },
            PhysicalColumns = [..softDeleted.PhysicalColumns, new PhysicalColumnMetadata { Name = "IsDeleted", SqlType = "bit", DefaultDefinition = "(0)" }]
        };
        var softDeleteOutput = Render(softDeleted, "grade-soft-delete");
        Require(softDeleteOutput["Repository"].Content.Contains("SET [IsDeleted]=1") &&
            !softDeleteOutput["Repository"].Content.Contains("DELETE FROM"), "Configured soft delete uses the physical policy");
        // New standard modules use the existing BS detail revision adapter. Legacy templates remain unchanged.
        foreach (var output in new[] { first, second })
        {
            Require(output["ReactDetail"].Content.Contains("recordVersion: record.rowVersion"), "Managed detail revision input");
            Require(output["DetailHook"].Content.Contains("context.expectedVersion") && output["DetailHook"].Content.Contains("rowVersion: revision"), "Captured edit revision used for PATCH");
            Require(output["DetailHook"].Content.Contains("revision: saved.rowVersion") && output["DetailHook"].Content.Contains("Missing edit revision"), "Revision refresh and missing-token rejection");
        }
        var nullableDefault = Fixture("Designation", "designation", 9100, 2501, 1401);
        nullableDefault.PhysicalColumns.Single(c => c.Name == "EffectiveDate").DefaultDefinition = "((NULL))";
        Require(Render(nullableDefault)["SqlTable"].Content.Contains("[EffectiveDate] DATE NULL DEFAULT (NULL)"), "Nullable physical SQL default");
        var mandatory = Fixture("Designation", "designation", 9100, 2501, 1401);
        mandatory.Layout.Columns.Single(c => c.FieldName == "name").IsReadOnly = true;
        Reject(mandatory, Request(mandatory), "STANDARD_MODULE_CONTRACT");
        var incompatible = Fixture("Designation", "designation", 9100, 2501, 1401);
        incompatible.Layout.Columns.Single(c => c.FieldName == "name").ControlType = "CHK";
        Reject(incompatible, Request(incompatible), "FIELD_CONFIGURATION");
        var reserved = Fixture("Designation", "designation", 9100, 2501, 1401);
        reserved.Layout.Columns.Single(c => c.FieldName == "name").FieldName = "recordVersion";
        Reject(reserved, Request(reserved), "STANDARD_MODULE_CONTRACT");
        var protectedField = Fixture("Designation", "designation", 9100, 2501, 1401);
        var protectedLayout = protectedField.Layout.Document with { AppLayoutMappings = protectedField.Layout.Document.AppLayoutMappings.Select(row => row.LayoutID == 9 ? row with { ColumnID = protectedField.Table.PrimaryKeyColumnId } : row).ToArray() };
        protectedField = protectedField with { Layout = protectedField.Layout with { Document = protectedLayout } };
        Reject(protectedField, Request(protectedField), "STANDARD_MODULE_CONTRACT");
        var repeated = Render(designation);
        Require(first.All(a => repeated[a.Key].Content == a.Value.Content), "Deterministic rendering");
        var d = designation.Layout.Document;
        var moved = d with { AppLayoutMappings = d.AppLayoutMappings.Select(row => row.LayoutID == 8 ? row with { RowNo = 3 } : row).ToArray() };
        var layoutUpdated = Render(designation with { Layout = designation.Layout with { Document = moved } });
        Require(layoutUpdated["FormTsx"].Content != first["FormTsx"].Content, "Section geometry regenerated");
        Require(layoutUpdated["TypeScriptModel"].Content == first["TypeScriptModel"].Content, "Layout does not redefine entity model");
        Require(layoutUpdated["Repository"].Content == first["Repository"].Content && layoutUpdated["SqlTable"].Content == first["SqlTable"].Content, "Layout does not redefine physical writes or DDL");
        var gridOnly = designation with { Layout = designation.Layout with { Document = d with {
            AppGridColumns = d.AppGridColumns.Select(column => column with { ColumnOrder = column.ColumnOrder + 1 }).ToArray()
        } } };
        Require(Execute(gridOnly, Request(gridOnly), false).Plan.Fingerprint != Execute(designation, Request(designation), false).Plan.Fingerprint,
            "Committed Grid metadata changes invalidate the captured plan");
        var gridUpdated = Render(gridOnly);
        Require(first.Where(artifact => artifact.Key != "SqlFreshMetadata").All(artifact => artifact.Value.Content == gridUpdated[artifact.Key].Content), "Grid-only ordering leaves executable module source unchanged");
        Require(first["SqlFreshMetadata"].Content != gridUpdated["SqlFreshMetadata"].Content, "Canonical seed captures changed grid order");
        var newColumn = new AppColumn { TableId = designation.Table.TableId, ColumnId = designation.Table.PrimaryKeyColumnId + 3, ColumnName = "Description", FieldName = "description", DataType = "text", ControlType = "TXA", ColumnHeader = "Description" };
        var columnUpdated = Render(designation with {
            Layout = designation.Layout with { Columns = [..designation.Layout.Columns, newColumn] },
            PhysicalColumns = [..designation.PhysicalColumns, new PhysicalColumnMetadata { Name = "Description", SqlType = "nvarchar", MaxLength = 400, Nullable = true }]
        });
        Require(columnUpdated["TypeScriptModel"].Content.Contains("description: string | null"), "New physical column in model");
        Require(columnUpdated["FormTsx"].Content == first["FormTsx"].Content, "Unplaced physical column does not change layout");
        Require(!columnUpdated["DetailHook"].Content.Contains("description: next.description"), "Unplaced field not submitted in edit projection");
        Require(!columnUpdated["DetailHook"].Content.Contains("description: values.description"), "Unplaced field not submitted in create projection");
        Require(columnUpdated["Repository"].Content.Contains("changes.Description.IsSpecified") && columnUpdated["Requests"].Content.Contains("[StringLength(200)]"), "New physical column in supplied-field repository and request");
        Require(columnUpdated["SqlTable"].Content.Contains("[Description] NVARCHAR(200) NULL"), "New physical column in review DDL");
        // Standard metadata options and scalar date validation use the same production renderer.
        var optionFixture = Fixture("Designation", "designation", 9100, 2501, 1401);
        var mixedName = optionFixture.Layout.Columns.Single(c => c.FieldName == "name");
        mixedName.ControlType = "RAD";
        mixedName.OptionsJson = "[\"Permanent\",{\"Value\":\"Contract\",\"Label\":\"Contract appointment\",\"Disabled\":true}]";
        var date = optionFixture.Layout.Columns.Single(c => c.FieldName == "effectiveDate");
        date.ValidationSettingsJson = "{\"Rules\":[{\"ValidationId\":\"dateRange\",\"Enabled\":true,\"MessageKey\":\"validation.dateRange\",\"Parameters\":{\"minDate\":\"2020-01-01\",\"maxDate\":\"2030-12-31\"}}]}";
        var optionOutput = Render(optionFixture);
        Require(optionOutput["FormTsx"].Content.Contains("BsRadioButtonControl") && optionOutput["FormTsx"].Content.Contains("radiogroup"), "Existing radio grouping and bound options");
        Require(optionOutput["FormTsx"].Content.Contains("Contract appointment"), "Static option label");
        Require(optionOutput["FormSchema"].Content.Contains("minDate") && optionOutput["WriteRules"].Content.Contains("2020-01-01") && optionOutput["WriteRules"].Content.Contains("2030-12-31"), "Matching UI and supplied-field date bounds");
        mixedName.OptionsJson = "[{\"Value\":1,\"Label\":\"Wrong wire type\"}]";
        Reject(optionFixture, Request(optionFixture), "FIELD_CONFIGURATION");
        mixedName.ControlType = "LKP";
        mixedName.OptionsJson = null;
        mixedName.SourceKey = "PhoneOwner";
        mixedName.ActionKey = "lookup.department";
        Reject(optionFixture, Request(optionFixture), "FIELD_CONFIGURATION");
        mixedName.ActionKey = null;
        mixedName.OptionLoadingMode = "eager";
        mixedName.OptionSearchMode = "server";
        Reject(optionFixture, Request(optionFixture), "FIELD_CONFIGURATION");
        // Extend a fresh committed-shaped fixture with actual existing UI aliases and physical facts.
        var mixed = Fixture("Designation", "designation", 9100, 2501, 1401);
        var added = new AppColumn[] {
            new() { TableId = mixed.Table.TableId, ColumnId = mixed.Table.PrimaryKeyColumnId + 3, ColumnName = "Category", FieldName = "category", DataType = "text", ControlType = "RAD", ColumnHeader = "Category", OptionsJson = "[\"A\",\"B\"]" },
            new() { TableId = mixed.Table.TableId, ColumnId = mixed.Table.PrimaryKeyColumnId + 4, ColumnName = "Tags", FieldName = "tags", DataType = "text", ControlType = "MCB", ColumnHeader = "Tags", OptionsJson = "[\"X\",\"Y\"]" },
            new() { TableId = mixed.Table.TableId, ColumnId = mixed.Table.PrimaryKeyColumnId + 5, ColumnName = "ExternalId", FieldName = "externalId", DataType = "text", ControlType = "TXT", ValueKind = "guid", ColumnHeader = "External ID" },
            new() { TableId = mixed.Table.TableId, ColumnId = mixed.Table.PrimaryKeyColumnId + 6, ColumnName = "Quantity", FieldName = "quantity", DataType = "integer", ControlType = "NUM", ColumnHeader = "Quantity" },
            new() { TableId = mixed.Table.TableId, ColumnId = mixed.Table.PrimaryKeyColumnId + 7, ColumnName = "Amount", FieldName = "amount", DataType = "decimal", ControlType = "DEC", ColumnHeader = "Amount", FormatJson = "{\"decimalPlaces\":2}" },
            new() { TableId = mixed.Table.TableId, ColumnId = mixed.Table.PrimaryKeyColumnId + 8, ColumnName = "Ratio", FieldName = "ratio", DataType = "float", ControlType = "NUM", ColumnHeader = "Ratio" },
            new() { TableId = mixed.Table.TableId, ColumnId = mixed.Table.PrimaryKeyColumnId + 9, ColumnName = "Enabled", FieldName = "enabled", DataType = "boolean", ControlType = "SWT", ColumnHeader = "Enabled" },
            new() { TableId = mixed.Table.TableId, ColumnId = mixed.Table.PrimaryKeyColumnId + 10, ColumnName = "StartsAt", FieldName = "startsAt", DataType = "time", ControlType = "TIM", ColumnHeader = "Starts at" },
            new() { TableId = mixed.Table.TableId, ColumnId = mixed.Table.PrimaryKeyColumnId + 11, ColumnName = "EffectiveUtc", FieldName = "effectiveUtc", DataType = "datetime", ControlType = "DTM", ValueKind = "instant", ColumnHeader = "Effective UTC" }
        };
        using var layoutSettings = JsonDocument.Parse("{}");
        var mixedDocument = mixed.Layout.Document;
        mixed = mixed with {
            Layout = mixed.Layout with {
                Columns = [..mixed.Layout.Columns, ..added],
                Document = mixedDocument with {
                    AppColumns = new([..mixedDocument.AppColumns.DbColumns, ..added.Select(c => new DesignerColumn(c.ColumnId, c.TableId))]),
                    AppLayoutMappings = [..mixedDocument.AppLayoutMappings.Select(row => row.LayoutID == 7 ? row with { RowSpan = added.Length + 1 } : row),
                        ..added.Select((c, i) => new DesignerLayout(11+i, "Control", 7, null, null, null, c.ColumnId, i+1, i+2, 1, 1, 6, $"mixed-{i}"))],
                    AppLayoutProperties = [..mixedDocument.AppLayoutProperties, ..added.Select((c, i) => new DesignerLayoutProperty(11+i, layoutSettings.RootElement.Clone()))]
                }
            },
            PhysicalColumns = [..mixed.PhysicalColumns,
                new PhysicalColumnMetadata { Name = "Category", SqlType = "nvarchar", MaxLength = 40, Nullable = true },
                new PhysicalColumnMetadata { Name = "Tags", SqlType = "nvarchar", MaxLength = 400, Nullable = true },
                new PhysicalColumnMetadata { Name = "ExternalId", SqlType = "uniqueidentifier", DefaultDefinition = "(newid())" },
                new PhysicalColumnMetadata { Name = "Quantity", SqlType = "int", DefaultDefinition = "(0)" },
                new PhysicalColumnMetadata { Name = "Amount", SqlType = "decimal", Precision = 10, Scale = 2, DefaultDefinition = "(0.00)" },
                new PhysicalColumnMetadata { Name = "Ratio", SqlType = "float", Precision = 53, Nullable = true },
                new PhysicalColumnMetadata { Name = "Enabled", SqlType = "bit", DefaultDefinition = "(0)" },
                new PhysicalColumnMetadata { Name = "StartsAt", SqlType = "time", Scale = 0, Nullable = true },
                new PhysicalColumnMetadata { Name = "EffectiveUtc", SqlType = "datetime2", Scale = 3, DefaultDefinition = "(sysutcdatetime())" }]
        };
        var mixedOutput = Render(mixed, "designation-mixed");
        var movedControl = mixed.Layout.Document with { AppLayoutMappings = mixed.Layout.Document.AppLayoutMappings.Select(row => row.LayoutID == 11
            ? row with { ParentLayoutID = 8, RowNo = 2, PositionIndex = 1 } : row).ToArray() };
        var sectionUpdated = Render(mixed with { Layout = mixed.Layout with { Document = movedControl } }, "designation-moved");
        Require(sectionUpdated["DetailHook"].Content.Contains("[\"effectiveDate\", \"category\"]"), "Moved control joins the saved destination Section binding");
        Require(sectionUpdated["FormTsx"].Content != mixedOutput["FormTsx"].Content, "Control movement changes emitted form placement");
        Require(sectionUpdated["Repository"].Content == mixedOutput["Repository"].Content && sectionUpdated["TypeScriptModel"].Content == mixedOutput["TypeScriptModel"].Content,
            "Moving a control between Sections preserves persistence and model membership");
        Require(mixedOutput["FormTsx"].Content.Contains("BsRadioButtonControl") && mixedOutput["FormTsx"].Content.Contains("BsDropdownControl"), "Static radio and multi-select existing controls");
        Require(mixedOutput["TypeScriptModel"].Content.Contains("tags: string[] | null"), "JSON-backed multi-select wire model");
        Require(mixedOutput["CSharpModels"].Content.Contains("public string[]? TagsValue") && mixedOutput["Repository"].Content.Contains("JsonSerializer.Serialize(changes.Tags.Value)"), "Existing JSON-backed collection storage pattern");
        Require(mixedOutput["WriteRules"].Content.Contains("Guid.TryParseExact") && !mixedOutput["TypeScriptModel"].Content.Contains("externalId: ''"), "GUID storage and SQL-owned default");
        Require(mixedOutput["WriteRules"].Content.Contains("Choose a valid option."), "Static option values validated by existing backend rules");
        Require(mixedOutput["TypeScriptModel"].Content.Contains("amount: number") && mixedOutput["TypeScriptModel"].Content.Contains("enabled: false"), "Safe numeric decimal and false default");
        Require(mixedOutput["FormSchema"].Content.Contains("fractionDigits: 2"), "Adopt existing decimal formatting alias");
        Require(mixedOutput["WriteRules"].Content.Contains("decimal.Round(changes.Amount.Value.Value, 2)"), "Physical scale validation");
        Require(mixedOutput["TypeScriptModel"].Content.Contains("startsAt: string | null") && mixedOutput["TypeScriptModel"].Content.Contains("effectiveUtc: string"), "Temporal wire mappings");
        var timeGridDocument = mixed.Layout.Document with { AppGridColumns = mixed.Layout.Document.AppGridColumns.Append(
            mixed.Layout.Document.AppGridColumns.First() with { ColumnID = mixed.Layout.Columns.Single(c => c.FieldName == "startsAt").ColumnId }).ToArray() };
        try
        {
            _ = Execute(mixed with { Layout = mixed.Layout with { Document = timeGridDocument } }, Request(mixed), true);
            throw new Exception("Expected unsupported logical time Grid projection diagnostic.");
        }
        catch (GenerationException error) when (error.Code == "STANDARD_MODULE_CONTRACT" && error.Message.Contains("STANDARD_GRID_TYPE", StringComparison.Ordinal))
        {
            Require(true, "Existing HRMS Grid projection incompatibility diagnosed before generation; time form/API support retained");
        }
        var mixedPlan = Execute(mixed, Request(mixed), false);
        mixed.PhysicalColumns.Single(c => c.Name == "Category").MaxLength = 60;
        Reject(mixed, Request(mixed) with { ExpectedPlanFingerprint = mixedPlan.Plan.Fingerprint }, "STALE_PLAN");
        var protectedDocument = mixed.Layout.Document with { AppPages = [mixed.Layout.Document.AppPages.Single() with { PageKey = "employee" }] };
        var protectedFixture = mixed with { Layout = mixed.Layout with { Document = protectedDocument } };
        Reject(protectedFixture, Request(protectedFixture), "STATIC_MODULE_PROTECTED");
        var unsafeDocument = mixed.Layout.Document with { AppPages = [mixed.Layout.Document.AppPages.Single() with { PageKey = "../unsafe" }] };
        var unsafeFixture = mixed with { Layout = mixed.Layout with { Document = unsafeDocument } };
        Reject(unsafeFixture, Request(unsafeFixture), "STANDARD_MODULE_CONTRACT");
        added[0].SourceKey = "UnreviewedSource";
        Reject(mixed, Request(mixed), "STANDARD_MODULE_CONTRACT");
        Console.WriteLine("PASS: independent standard React/C#/SQL renderer fixtures and regeneration; native target acceptance remains separate.");
    }
    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "GmgPhaseTwoCoreChecks";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
