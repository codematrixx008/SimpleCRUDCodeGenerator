using System.Globalization;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Generation.Resolvers;

/// <summary>API shape/nullability is the reviewed contract; UI requiredness never silently changes it.</summary>
public sealed class ModuleFieldContractResolver(TypeScriptModelTargetProvider targets, TypeScriptModelResolver models)
{
    public IReadOnlyDictionary<string, string> Resolve(FormSchemaSnapshot snapshot, int pageId, string revision)
    {
        var detailTab = snapshot.Document.AppTabs.ChildTabs.Single(t => t.TabType == "Detail");
        _ = models.Resolve(snapshot, new(pageId, detailTab.TabID, revision));
        var table = snapshot.Document.AppPages.Single(p => p.PageID == pageId).PrimaryTableID!.Value;
        var target = targets.Resolve(table);
        var limits = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var field in target.FormFields)
        {
            var column = snapshot.Columns.Single(c => c.ColumnId == field.ColumnId);
            if (field.DataType is not ("text" or "string" or "nvarchar" or "varchar") && column.DataType is not ("text" or "nvarchar" or "varchar")) continue;
            var physicalMaximum = field.PhysicalMaxLength ?? throw new GenerationException("API_FIELD_CONTRACT", "Missing reviewed physical length: " + field.FieldName);
            var physicalMinimum = field.PhysicalMinLength ?? 1;
            var length = column.Length ?? physicalMaximum;
            if (length < physicalMinimum || length > physicalMaximum)
                throw new GenerationException("API_FIELD_CONTRACT", "Metadata length exceeds the reviewed API/physical field contract: " + field.FieldName);
            limits[field.FieldName] = length.ToString(CultureInfo.InvariantCulture);
        }
        return limits;
    }
}
