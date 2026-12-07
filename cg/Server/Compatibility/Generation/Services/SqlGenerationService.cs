using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Projects;
using System.Text.RegularExpressions;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Add reviewed SQL artifacts to the existing project plan. No database executor is involved.</summary>
public sealed class SqlGenerationService(SqlGenerationResolver resolver, SqlGenerationRenderer renderer, BaselineSourceReader baseline)
{
    public const string Selection = "SqlModule";

    private static void ValidateSql(string path, string content, CancellationToken ct)
    {
        try { SqlReviewSourceValidator.Validate(path, content, ct); }
        catch (WorkspaceException ex) { throw new GenerationException(ex.Code, ex.Message); }
    }
    public RenderedArtifact PreviewDec01DepartmentTable(FormSchemaSnapshot snapshot, ModuleGenerationSelection selection, CancellationToken ct)
    {
        if (selection.ModuleId != "departments" || selection.PageId != 1100)
            throw new GenerationException("DEC01_SQL_REVIEW_SCOPE", "Only Department physical DDL is reviewed here.");
        var model = resolver.Resolve(selection.ModuleId, snapshot, selection);
        var path = "database/Review/Fresh/Tables/" + model.TableFileName;
        var content = renderer.RenderTable(model, ct);
        var original = baseline.ReadDec01DepartmentPreview(Dec01DepartmentBackendReview.TablePath);
        // Compare SQL tokens without changing whitespace inside string literals.
        static IEnumerable<string> Tokens(string value) => Regex.Matches(
            Regex.Replace(value, @"(?m)^--[^\r\n]*", ""), @"N?'(?:''|[^'])*'|[A-Za-z_][A-Za-z_0-9]*|\d+|[^\s]")
            .Cast<Match>().Select(match => match.Value);
        if (model.TableFileName != "011_Department.sql" || !Tokens(content).SequenceEqual(Tokens(original.Content), StringComparer.Ordinal))
            throw new GenerationException("SQL_CAPABILITY", "Physical Department DDL differs from Dec01 reference.");
        ValidateSql(path, content, ct);
        return new("SqlTable", path, content, renderer.Version,
            WorkspaceSourceReader.Hash(System.Text.Encoding.UTF8.GetBytes(content)), model.ColumnCount, original.Content, original.Hash,
            GenerationPlanner.Fingerprint(snapshot),
            [new("DEC01_SQL_TABLE_REVIEW_ONLY", "warning", "Physical table review only. Department already exists in HRMS Base. Do not execute this fresh DDL on the installed database. Grid/option dispatch and metadata deployment are excluded.")]);
    }

    public static PlannedArtifact PlanStandardTable(SqlGenerationModel model)
    {
        var path = $"database/Tables/{model.TableFileName}";
        return new(new ArtifactDescriptor(GenerationPlanner.Id(model.ModuleId, "SqlTable"), model.ModuleId,
            "SqlTable", path, path, "sql.table", true, BaselineBacked: false), "Generate", [], []);
    }

    public ProjectGenerationResult RenderStandardTable(ProjectGenerationResult original, SqlGenerationModel model, CancellationToken ct)
    {
        var planned = PlanStandardTable(model);
        var path = planned.Artifact.RelativePath;
        var content = "-- Scope  : Project\n-- Module : " + Path.GetFileNameWithoutExtension(model.TableFileName) + "\n" + renderer.RenderTable(model, ct);
        ValidateSql(path, content, ct);
        var registry = new ArtifactRegistry();
        foreach (var artifact in original.Plan.Artifacts) registry.Add(artifact.Artifact);
        registry.Add(planned.Artifact);
        var output = original.Artifacts.Append(new RenderedArtifact("SqlTable", path, content, renderer.Version,
            WorkspaceSourceReader.Hash(System.Text.Encoding.UTF8.GetBytes(content)), model.ColumnCount, null, null,
            original.Plan.Fingerprint, [new("STANDARD_SQL_FRESH_REVIEW_ONLY", "warning", "Fresh table source review only. The installed common database already has this table and committed metadata. Never run this script as a migration.")]))
            .OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray();
        return new(original.Plan with {
            Artifacts = original.Plan.Artifacts.Append(planned).OrderBy(a => a.Artifact.ArtifactId, StringComparer.Ordinal).ToArray(),
            Fingerprint = GenerationPlanner.Fingerprint(new { original.Plan.Fingerprint, Output = output.Select(a => new { a.RelativePath, a.ContentHash }) })
        }, output);
    }

    internal static PlannedArtifact PlanStandardMetadata(ResolvedModuleContract contract)
    {
        var path = $"database/SeedData/900_{contract.Metadata.Table.TableName}_Metadata.sql";
        return new(new ArtifactDescriptor(GenerationPlanner.Id(contract.Registration.ModuleKey, "SqlFreshMetadata"), contract.Registration.ModuleKey,
            "SqlFreshMetadata", path, path, null, true, BaselineBacked: false), "Generate", [], []);
    }

    internal ProjectGenerationResult RenderStandardMetadata(ProjectGenerationResult original, ResolvedModuleContract contract, CancellationToken ct)
    {
        var planned = PlanStandardMetadata(contract);
        var content = FreshModuleMetadata.Render(contract);
        ValidateSql(planned.Artifact.RelativePath, content, ct);
        var output = original.Artifacts.Append(new RenderedArtifact("SqlFreshMetadata", planned.Artifact.RelativePath, content, renderer.Version,
            WorkspaceSourceReader.Hash(System.Text.Encoding.UTF8.GetBytes(content)), contract.Metadata.Layout.Columns.Length,
            null, null, original.Plan.Fingerprint, [])).ToArray();
        return new(original.Plan with {
            Artifacts = original.Plan.Artifacts.Append(planned).ToArray(),
            Fingerprint = GenerationPlanner.Fingerprint(new { original.Plan.Fingerprint, Output = output.Select(a => new { a.RelativePath, a.ContentHash }) })
        }, output);
    }

    public sealed record PreparedSqlModule(SqlGenerationModel Model, string Upgrade, string Replacement);

    public RenderedArtifact PreviewDec01DepartmentMetadata(FormSchemaSnapshot snapshot, ModuleGenerationSelection selection, CancellationToken ct)
    {
        // Reuse the committed-revision, physical DDL, model and single-grid validation.
        _ = PreviewDec01DepartmentTable(snapshot, selection, ct);
        var model = resolver.Resolve(selection.ModuleId, snapshot, selection);
        try { new CodeGenerator.Api.Services.Designer.DesignerSchemaValidator().Validate(snapshot.Document); }
        catch (CodeGenerator.Api.Repositories.MetadataValidationException ex)
        {
            throw new GenerationException("DEC01_SQL_METADATA", ex.Message);
        }
        var path = "database/Review/Modules/departments/Upgrade/Department_Metadata.sql";
        var content = Dec01DepartmentMetadataReview.Wrap(SqlMetadataDeployment.Render(model, snapshot, dec01Existing: true));
        ValidateSql(path, content, ct);
        return new("SqlMetadataUpgrade", path, content, "dec01-metadata-review-v1",
            WorkspaceSourceReader.Hash(System.Text.Encoding.UTF8.GetBytes(content)), model.ColumnCount,
            null, null, GenerationPlanner.Fingerprint(snapshot),
            [new("DEC01_METADATA_MANUAL_ONLY", "warning", "Shared database: Final Save already persists metadata. This script is for a separate compatible development database only, after backup and explicit operator approval. No SQL execution by Code Generator."),
             new("DEC01_METADATA_STRUCTURE_GUARD", "warning", "Requires existing matching layout/grid identities, installed Designer extensions and Standard GridId 1011. No hierarchy replacement, table creation, toolbar deployment or dispatcher changes.")]);
    }

    public IReadOnlyList<PreparedSqlModule> Prepare(IReadOnlyDictionary<int, FormSchemaSnapshot> snapshots,
        IReadOnlyList<ModuleGenerationSelection> modules, CancellationToken ct)
    {
        var pages = modules.Select(m => snapshots[m.PageId].Document).ToArray();
        if (pages.SelectMany(p => p.AppLayoutMappings).GroupBy(l => l.LayoutID).Any(g => g.Count() > 1) ||
            pages.SelectMany(p => p.AppTabs.Tabs.Concat(p.AppTabs.ChildTabs)).GroupBy(t => t.TabID).Any(g => g.Count() > 1) ||
            pages.SelectMany(p => p.AppSections).GroupBy(s => s.SectionID).Any(g => g.Count() > 1))
            throw new GenerationException("SQL_DEPLOYMENT_SCOPE", "Selected modules share definition or layout identities. Review ownership before deployment.");
        var result = new List<PreparedSqlModule>();
        foreach (var selection in modules.OrderBy(m => m.ModuleId, StringComparer.Ordinal))
        {
            ct.ThrowIfCancellationRequested();
            var snapshot = snapshots[selection.PageId];
            var model = resolver.Resolve(selection.ModuleId, snapshot, selection);
            ValidateSharedCapabilities(model);
            result.Add(new(model, SqlMetadataDeployment.Render(model, snapshot),
                SqlMetadataDeployment.Render(model, snapshot, replaceStructure: true)));
        }
        return result;
    }

    private void ValidateSharedCapabilities(SqlGenerationModel model)
    {
        // The target currently uses a closed, reviewed GridID and OptionSource dispatch.
        // Never silently invent a SQL route or broaden these allowlists from user metadata.
        var grid = baseline.Read("database/StoredProcedures/" + model.GridProcedure + ".sql").Content;
        var options = baseline.Read("database/StoredProcedures/" + model.OptionProcedure + ".sql").Content;
        var allowlist = Regex.Match(grid, @"@GridId\s+NOT\s+IN\s*\(([^)]*)\)", RegexOptions.IgnoreCase);
        var dispatch = baseline.Read("server/ptsOffice.Api/Modules/Grids/Data/GridRepository.cs").Content;
        var route = dispatch.Split('\n').Any(line => line.Contains("=> \"dbo." + model.GridProcedure + "\"", StringComparison.Ordinal) &&
            Regex.IsMatch(line, @"\b" + model.GridId + @"\b"));
        if (!allowlist.Success || !allowlist.Groups[1].Value.Split(',').Any(id => id.Trim() == model.GridId.ToString(System.Globalization.CultureInfo.InvariantCulture)) ||
            !route || !options.Contains("@source = N'" + model.OptionSource + "'", StringComparison.Ordinal))
            throw new GenerationException("SQL_CAPABILITY", "The pinned GridID or OptionSource dispatcher does not support " + model.ModuleId + ".");
        var ddl = baseline.Read("database/Tables/" + model.TableFileName).Content;
        var expected = "CREATE TABLE dbo." + model.TableName + "(" + string.Join(",", model.Definitions) + "); GO";
        static string Normalize(string value) => Regex.Replace(Regex.Replace(value, @"(?m)^--[^\r\n]*", ""), @"\s+", "");
        if (Normalize(ddl) != Normalize(expected))
            throw new GenerationException("SQL_CAPABILITY", "Physical DDL differs from the pinned fresh database setup: " + model.TableName);
    }

    public static ProjectPlan PlanAdditions(ProjectPlan original, IReadOnlyList<PreparedSqlModule> prepared)
    {
        var additions = new List<PlannedArtifact>();
        var prefix = prepared.Count == 1 ? "database/Review/Modules/" + prepared[0].Model.ModuleId + "/" : "database/Review/";
        var owner = prepared.Count == 1 ? prepared[0].Model.ModuleId : "shared";
        foreach (var entry in prepared)
        {
            var model = entry.Model;
            var table = "database/Review/Fresh/Tables/" + model.TableFileName;
            Add(model.ModuleId, "SqlTable", table, "sql.table", []);
            Add(model.ModuleId, "SqlGridMetadata", "database/Review/Fresh/SeedData/" + model.TableName + "_GridMetadata.sql", "sql.grid-metadata", [table]);
        }
        Add(owner, "SqlMetadataUpgrade", prefix + "Upgrade/SelectedModuleMetadata.sql", null, []);
        Add(owner, "SqlStructuralMetadataUpgrade", prefix + "Upgrade/SelectedModuleStructure.sql", null, []);
        Add(owner, "SqlFreshSetup", prefix + "Fresh/Complete_Setup.sql", null, []);
        void Add(string module, string type, string path, string? template, string[] dependencies)
        {
            additions.Add(new(new ArtifactDescriptor(GenerationPlanner.Id(module, type), module, type, path, path,
                template, true, BaselineBacked: false), "Generate", [], [], FileDependencies: dependencies));
        }
        var all = original.Artifacts.Concat(additions).ToArray();
        var registry = new ArtifactRegistry();
        foreach (var item in all) registry.Add(item.Artifact);
        return original with { Artifacts = all.OrderBy(a => a.Artifact.ArtifactId, StringComparer.Ordinal).ToArray() };
    }

    public ProjectGenerationResult Render(ProjectGenerationResult original,
        IReadOnlyDictionary<int, FormSchemaSnapshot> snapshots, IReadOnlyList<ModuleGenerationSelection> modules,
        CancellationToken ct, IReadOnlyList<PreparedSqlModule>? prepared = null)
    {
        prepared ??= Prepare(snapshots, modules, ct);
        var registry = new ArtifactRegistry();
        foreach (var item in original.Plan.Artifacts) registry.Add(item.Artifact);
        var planned = original.Plan.Artifacts.ToList();
        var output = original.Artifacts.ToList();
        var generatedTables = new Dictionary<string, string>(StringComparer.Ordinal);
        var deployments = prepared.Select(p => p.Upgrade).ToArray();
        var replacementDeployments = prepared.Select(p => p.Replacement).ToArray();
        // Single-module output has separate bundles, so applying it cannot overwrite a pair deployment.
        var bundlePrefix = prepared.Count == 1 ? "database/Review/Modules/" + prepared[0].Model.ModuleId + "/" : "database/Review/";
        var bundleOwner = prepared.Count == 1 ? prepared[0].Model.ModuleId : "shared";
        foreach (var entry in prepared)
        {
            ct.ThrowIfCancellationRequested();
            var model = entry.Model;
            var tablePath = "database/Review/Fresh/Tables/" + model.TableFileName;
            var tableContent = renderer.RenderTable(model, ct);
            generatedTables.Add("Tables/" + model.TableFileName, tableContent);
            Add("SqlTable", tablePath, "sql.table", tableContent, []);
            Add("SqlGridMetadata", "database/Review/Fresh/SeedData/" + model.TableName + "_GridMetadata.sql",
                "sql.grid-metadata", renderer.RenderGridMetadata(model, ct), [tablePath]);

            void Add(string type, string path, string template, string content, string[] dependencies)
            {
                var descriptor = new ArtifactDescriptor(GenerationPlanner.Id(model.ModuleId, type), model.ModuleId,
                    type, path, path, template, true, BaselineBacked: false);
                registry.Add(descriptor);
                ValidateSql(path, content, ct);
                planned.Add(new(descriptor, "Generate", [], [], FileDependencies: dependencies));
                output.Add(new(type, path, content, renderer.Version,
                    WorkspaceSourceReader.Hash(System.Text.Encoding.UTF8.GetBytes(content)), model.ColumnCount,
                    null, null, original.Plan.Fingerprint, []));
            }
        }
        static string Wrap(IEnumerable<string> scripts, bool requireApproval = false) => """
            -- Review before operator execution. Use a dedicated SQLCMD session.
            -- No physical schema migration or business-data deletion.
            :ON ERROR EXIT
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            IF @@TRANCOUNT <> 0 THROW 51022, N'Use a dedicated connection without an open transaction.', 1;
            SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
            BEGIN TRY
                BEGIN TRANSACTION;
                DECLARE @MetadataLockResult int;
                EXEC @MetadataLockResult = sys.sp_getapplock
                    @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
                    @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 10000;
                IF @MetadataLockResult < 0 THROW 51024, N'Cannot acquire application metadata lock.', 1;
            """ + "\n" + (requireApproval ? "DECLARE @ApproveSelectedStructureReplacement bit = 0;\nIF @ApproveSelectedStructureReplacement <> 1 THROW 51025, N'Review destination differences and back up before explicitly enabling structural metadata replacement.', 1;\n" : "") + string.Join("\n", scripts) + "\n" + """
                COMMIT TRANSACTION;
            END TRY
            BEGIN CATCH
                IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
                SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
                THROW;
            END CATCH;
            SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
            GO
            """ + "\n";
        AddBundle("SqlMetadataUpgrade", bundlePrefix + "Upgrade/SelectedModuleMetadata.sql", Wrap(deployments));
        AddBundle("SqlStructuralMetadataUpgrade", bundlePrefix + "Upgrade/SelectedModuleStructure.sql", Wrap(replacementDeployments, requireApproval: true));
        var setup = SqlFreshSetupAssembler.Assemble(baseline.Read("database/Utilities/Combined_Setup.sql").Content, generatedTables, baseline);
        AddBundle("SqlFreshSetup", bundlePrefix + "Fresh/Complete_Setup.sql", SqlFreshSetupAssembler.AppendDesignerExtensions(setup).TrimEnd() + "\n\n-- Fresh seeded database only: replace selected page placements and grid presentation.\n" + Wrap(replacementDeployments));

        void AddBundle(string type, string path, string content)
        {
            var descriptor = new ArtifactDescriptor(bundleOwner + "." + type, bundleOwner, type, path, path, null, true, BaselineBacked: false);
            registry.Add(descriptor);
            ValidateSql(path, content, ct);
            planned.Add(new(descriptor, "Generate", [], []));
            output.Add(new(type, path, content, renderer.Version,
                WorkspaceSourceReader.Hash(System.Text.Encoding.UTF8.GetBytes(content)), 0, null, null,
                original.Plan.Fingerprint, []));
        }
        var files = output.OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray();
        var plan = original.Plan with
        {
            Artifacts = planned.OrderBy(a => a.Artifact.ArtifactId, StringComparer.Ordinal).ToArray(),
            Fingerprint = GenerationPlanner.Fingerprint(new { original.Plan.Fingerprint, SqlVersion = renderer.Version,
                Output = files.Select(a => new { a.RelativePath, a.ContentHash }) }),
            Diagnostics = original.Plan.Diagnostics.Append(new GenerationDiagnostic("SQL_REVIEW_ONLY", "warning",
                "SQL review only. Complete_Setup includes the pinned shared database superset followed by selected page/grid metadata replacement. Default upgrade requires unchanged identities. SelectedModuleStructure is an explicit opt-in replacement of selected page/grid metadata only; physical schema changes require a reviewed migration. Execute nothing automatically.")).ToArray()
        };
        return new(plan, files);
    }
}
