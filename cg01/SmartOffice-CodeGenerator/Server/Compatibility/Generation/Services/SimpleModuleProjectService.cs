using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Templating;
using System.Text.RegularExpressions;

namespace CodeGenerator.Api.Generation.Services;

public sealed record SimpleModuleSpecification(int TableId, int GridId, int PageId, string Name, string TableName, string[] Dependencies, SimpleModuleField[] Fields,
    SimpleModuleReviewIdentity? ReviewIdentity = null);
public sealed record SimpleModuleReviewIdentity(int PrimaryKeyColumnId, int ParentTabId, int ListTabId, int DetailTabId, int SectionId, int SectionLayoutId);
public sealed record SimpleModuleField(int ColumnId, string PhysicalName, string FieldName, string DataType,
    string ControlType, bool Nullable, string? Source, string? DependsOn, string SqlDefinition,
    int? PhysicalMaxLength = null, int? PhysicalMinLength = null);
public sealed record SimpleModuleProjectOutput(IReadOnlyDictionary<string, string> Files, IReadOnlyList<PlannedArtifact> Plan, IReadOnlyList<string> ModuleOrder);

/// <summary>Independent explicit-capability project generation. Callers supply reviewed physical specifications;
/// it does not widen production target registration or infer physical constraints from UI metadata.</summary>
public static class SimpleModuleProjectService
{
    public static SimpleModuleProjectOutput Build(SimpleModuleSpecification[] entities, string packKey,
        ITemplateEngine engine, FormSchemaRenderer forms, SqlGenerationRenderer sql, IEnumerable<string> skeletonPaths, string sqlFolder = "Fixture", bool dec01StandardReview = false)
    {
        int PrimaryKey(SimpleModuleSpecification e) => dec01StandardReview
            ? e.ReviewIdentity!.PrimaryKeyColumnId : e.TableId * 10;
        TypeScriptLiteralSerializer.Identifier(packKey);
        var clientRoot = "client/src/modules/" + packKey;
        TypeScriptLiteralSerializer.Identifier(sqlFolder);
        var sqlRoot = "database/Review/" + sqlFolder;
        if (entities.Length == 0 || entities.Select(e => e.TableId).Distinct().Count() != entities.Length ||
            entities.Select(e => e.GridId).Distinct().Count() != entities.Length || entities.Any(e => e.GridId is < 1001 or > 1999) ||
            entities.Select(e => e.PageId).Distinct().Count() != entities.Length || entities.Any(e => e.PageId < 1000 || e.PageId % 100 != 0))
            throw new GenerationException("SIMPLE_MASTER_DATA_CONTRACT", "Expected distinct module, grid and page identities.");
        if (entities.Select(e => e.Name).Distinct(StringComparer.OrdinalIgnoreCase).Count() != entities.Length ||
            entities.Select(e => e.TableName).Distinct(StringComparer.OrdinalIgnoreCase).Count() != entities.Length)
            throw new GenerationException("SIMPLE_MASTER_DATA_CONTRACT", "Duplicate module names.");
        if (dec01StandardReview && (entities.Any(e => e.ReviewIdentity is not { } ids ||
                ids.ParentTabId != e.PageId || ids.PrimaryKeyColumnId <= 0 || ids.ListTabId <= 0 || ids.DetailTabId <= 0 ||
                ids.SectionId <= 0 || ids.SectionLayoutId <= 0) ||
            entities.SelectMany(e => new[] { e.ReviewIdentity!.ParentTabId, e.ReviewIdentity.ListTabId, e.ReviewIdentity.DetailTabId }).Distinct().Count() != entities.Length * 3 ||
            entities.Select(e => e.ReviewIdentity!.SectionId).Distinct().Count() != entities.Length ||
            entities.Select(e => e.ReviewIdentity!.SectionLayoutId).Distinct().Count() != entities.Length))
            throw new GenerationException("SIMPLE_MASTER_DATA_CONTRACT", "Explicit distinct committed-review identities are required for the standard profile.");
        foreach (var entity in entities)
        {
            TypeScriptLiteralSerializer.Identifier(entity.Name);
            TypeScriptLiteralSerializer.Identifier(entity.TableName);
            if (entity.Fields.Length == 0 || entity.Fields.Select(f => f.ColumnId).Distinct().Count() != entity.Fields.Length ||
                entity.Fields.Select(f => f.FieldName).Distinct(StringComparer.OrdinalIgnoreCase).Count() != entity.Fields.Length ||
                entity.Fields.Any(f => f.ColumnId == PrimaryKey(entity)) ||
                entity.Fields.Count(f => f.FieldName == "name" && f.DataType == "text" && !f.Nullable) != 1)
                throw new GenerationException("SIMPLE_MASTER_DATA_CONTRACT", "Invalid simple master-data fields.");
            foreach (var field in entity.Fields)
            {
                TypeScriptLiteralSerializer.Identifier(field.PhysicalName);
                TypeScriptLiteralSerializer.Identifier(field.FieldName);
            }
        }
        // Current HRMS review supports plain scalar text master-data only. Do not
        // silently emit the legacy Options API or infer a new lookup policy.
        if (dec01StandardReview && entities.Any(e => e.Dependencies.Length != 0 ||
            e.Fields.Any(f => f.DataType != "text" || f.ControlType != "TXT" || f.Source is not null || f.DependsOn is not null)))
            throw new GenerationException("SIMPLE_MASTER_DATA_CONTRACT", "Dec01 standard review supports independent text fields only.");
        var allColumnIds = entities.SelectMany(e => e.Fields.Select(f => f.ColumnId).Prepend(PrimaryKey(e))).ToArray();
        if (allColumnIds.Any(id => id <= 0) || allColumnIds.Distinct().Count() != allColumnIds.Length)
            throw new GenerationException("SIMPLE_MASTER_DATA_CONTRACT", "Duplicate or invalid project column identity.");
        var byName = entities.ToDictionary(e => e.Name, StringComparer.Ordinal);
        var byTable = entities.ToDictionary(e => e.TableName, StringComparer.Ordinal);
        foreach (var entity in entities)
        {
            foreach (var field in entity.Fields)
            {
                var reference = Regex.Match(field.SqlDefinition, @"\bREFERENCES\s+dbo\.([A-Za-z_][A-Za-z0-9_]*)\(Id\)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
                if (!reference.Success) continue;
                if (!byTable.TryGetValue(reference.Groups[1].Value, out var owner) ||
                    (owner.Name != entity.Name && !entity.Dependencies.Contains(owner.Name, StringComparer.Ordinal)))
                    throw new GenerationException("SIMPLE_MASTER_DATA_CONTRACT", "Foreign-key target is missing from the declared dependency graph.");
            }
        }
        var ordered = new List<SimpleModuleSpecification>();
        var visiting = new HashSet<string>(StringComparer.Ordinal);
        void Visit(string name)
        {
            if (ordered.Any(e => e.Name == name)) return;
            if (!byName.TryGetValue(name, out var entity) || !visiting.Add(name)) throw new GenerationException("DEPENDENCY_CYCLE", "Invalid module dependency: " + name);
            foreach (var dependency in entity.Dependencies) Visit(dependency);
            visiting.Remove(name);
            ordered.Add(entity);
        }
        foreach (var entity in entities) Visit(entity.Name);
        var outputs = new Dictionary<string, string>(StringComparer.Ordinal);
        var planned = new List<PlannedArtifact>();
        var models = new TypeScriptModelRenderer(engine);
        foreach (var entity in ordered)
        {
            var prefix = clientRoot + "/" + entity.Name.ToLowerInvariant();
            var columns = entity.Fields.Select(f => new AppColumn
            {
                TableId = entity.TableId, ColumnId = f.ColumnId, ColumnName = f.PhysicalName,
                FieldName = f.FieldName, ColumnHeader = f.PhysicalName, DataType = f.DataType,
                ControlType = f.ControlType, IncludedInForm = true, SourceKey = f.Source,
                IsRequired = !f.Nullable, Length = f.PhysicalMaxLength,
                ValueAdapterKey = f.Source is null ? null : "NullableNumericOption",
                OptionLoadingMode = f.Source is null ? null : "lazy", OptionSearchMode = f.Source is null ? null : "local",
                ValueKind = f.DataType == "integer" ? "integer" : null, OptionDependsOnJson = f.DependsOn
            }).ToArray();
            var idColumn = new AppColumn { TableId = entity.TableId, ColumnId = PrimaryKey(entity), ColumnName = "Id", FieldName = "id", DataType = "integer" };
            var target = new TypeScriptModelTargetContract(entity.TableId, entity.Name, prefix + "/model/" + entity.Name + "Model.ts",
                entity.Fields.Select(f => new TypeScriptModelFieldContract(f.ColumnId, f.PhysicalName, f.FieldName,
                    f.DataType, f.Nullable, f.Nullable ? "null" : "emptyString", f.PhysicalMaxLength, f.PhysicalMinLength)).ToArray(), [new(idColumn.ColumnId, "Id", "id", "integer", false)], dec01StandardReview);
            var resolved = TypeScriptModelResolver.ResolveColumns(target, columns.Append(idColumn).ToArray());
            outputs.Add(target.RelativePath, models.Render(resolved));
            var lower = char.ToLowerInvariant(entity.Name[0]) + entity.Name[1..];
            var schemaTarget = new TargetModuleContract(entity.TableId, prefix + "/config/" + lower + ".schema.ts",
                entity.Name + "FormValues", "../model/" + entity.Name + "Model", entity.Name.ToUpperInvariant() + "_FORM_SCHEMA", entity.Name.ToUpperInvariant() + "_FORM_FIELDS", entity.Fields.Any(f => f.Source is not null) ? entity.Name.ToUpperInvariant() + "_FORM_ADAPTERS" : null,
                entity.Fields.Select(f => f.FieldName).ToArray(), entity.Fields.Select(f => f.Source).OfType<string>().Distinct().ToArray(), [], []);
            var resolver = new FormFieldResolver();
            var validator = new FormSchemaValidator();
            var schema = new FormSchemaGenerationModel(schemaTarget, columns.Select((column, index) =>
                resolver.Resolve(column, index, schemaTarget, columns.ToDictionary(c => c.ColumnId))).ToArray());
            validator.ValidateTarget(schemaTarget);
            validator.Validate(schema);
            outputs.Add(schemaTarget.RelativePath, forms.Render(schema));
            var definitions = new[] { "Id INT IDENTITY(1,1) NOT NULL PRIMARY KEY" }.Concat(entity.Fields.Select(f => f.SqlDefinition)).ToArray();
            if (dec01StandardReview) definitions = [.. definitions, "RowVersion ROWVERSION NOT NULL"];
            var ddlModel = new SqlGenerationModel(lower, entity.TableName, entity.TableId, entity.GridId,
                entity.TableName + ".sql", definitions,
                [], entity.Fields.Length + 1, "FixtureGrid", "FixtureOptions", entity.TableName);
            var ddl = sql.RenderTable(ddlModel, CancellationToken.None);
            var ddlPath = sqlRoot + "/" + entity.TableName + ".sql";
            SqlReviewSourceValidator.Validate(ddlPath, ddl, CancellationToken.None);
            outputs.Add(ddlPath, ddl);
            void Plan(string kind, string path, string[] dependencies) => planned.Add(new(new(packKey + "." + lower + "." + kind, lower, kind, path, path, null, true, BaselineBacked: false), "Generate", [], [], FileDependencies: dependencies));
            Plan("TypeScriptModel", target.RelativePath, []);
            Plan("FormSchema", schemaTarget.RelativePath, [target.RelativePath]);
            Plan("SqlTable", ddlPath, entity.Dependencies.Select(d => sqlRoot + "/" + byName[d].TableName + ".sql").ToArray());
            SimpleModulePackRenderer.AddEntity(engine, target, schemaTarget, entity.TableName, entity.GridId, entity.PageId, definitions,
                entity.Fields.Select(f => (f.FieldName, f.ControlType)).ToArray(), outputs, planned, clientRoot + "/gridIds.ts", dec01StandardReview ? entity.ReviewIdentity : null);
        }
        if (dec01StandardReview)
            Dec01StandardModuleRegistration.Add(outputs, planned, ordered, packKey, clientRoot, skeletonPaths);
        else
            SimpleModuleProjectRegistration.Add(engine, outputs, planned, ordered.Select(e => (e.Name, e.GridId, e.TableName)), packKey, clientRoot, skeletonPaths);
        return new(outputs, planned, ordered.Select(e => e.Name).ToArray());
    }
}
