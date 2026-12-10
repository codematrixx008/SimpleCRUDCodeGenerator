using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

// Adopt legacy section binding and projection patterns, using only the shared fresh layout snapshot.
internal static class DetailHookTokenBuilder
{
    internal static void Build(GenerationMetadata model, IDictionary<string, string> tokens, PartialTemplateRenderer partials)
    {
        var fields = model.Fields.Where(f => f.FormSchema is not null && !f.IsPersistedPresentation).OrderBy(f => f.ColumnId).ToArray();
        var writable = fields.Where(f => f.FormCandidate).ToArray();
        var createFields = writable.Where(f => model.PageModule is null || model.PageModule.Policy.CreateColumnIds.Contains(f.ColumnId)).ToArray();
        var updateFields = writable.Where(f => model.PageModule is null || model.PageModule.Policy.UpdateColumnIds.Contains(f.ColumnId)).ToArray();
        var key = model.Fields.Single(f => f.ColumnId == model.PrimaryKeyColumnId);
        var version = model.Fields.SingleOrDefault(f => f.SqlIsRowVersion == true);
        var export = model.EntityName.ToUpperInvariant() + "_FORM_FIELDS";
        var lookup = fields.ToDictionary(f => f.ColumnId);
        var sections = model.FormLayout.Sections.Where(s => s.Visible && s.Related is null).OrderBy(s => s.SectionId).ToArray();
        var sectionRows = sections.Select((s, index) =>
        {
            var names = s.Controls.Where(c => lookup.ContainsKey(c.ColumnId)).OrderBy(c => c.ColumnId).Select(c => lookup[c.ColumnId].WireName).ToArray();
            return PartialTemplateRenderer.Context(("name_literal", JsonSerializer.Serialize(s.Name)),
                ("fields_literal", JsonSerializer.Serialize(names)), ("comma", index < sections.Length - 1 ? "," : ""));
        });
        tokens.Add("hook_sections", partials.Render(PartialTemplateId.HookSectionBindings,
            ("fields_export", export), ("sections", PartialTemplateRenderer.Collection(sectionRows))));
        string Projection(GenerationField[] selected, string projection, bool trailingComma = false)
        {
            var rows = selected.Select((f, index) => PartialTemplateRenderer.Context(
                ("wire_name", f.WireName), ("array", f.StringArray is not null),
                ("comma", trailingComma || index < selected.Length - 1 ? "," : "")));
            return partials.Render(PartialTemplateId.HookProjection, ("projection", projection),
                ("fields", PartialTemplateRenderer.Collection(rows)));
        }
        tokens.Add("hook_field_projection", Projection(fields, "read"));
        tokens.Add("hook_merge_projection", Projection(updateFields, "values", trailingComma: true));
        tokens.Add("hook_create_projection", Projection(createFields, "values"));
        tokens.Add("hook_patch_projection", Projection(updateFields, "patch"));
        var header = model.SearchColumnIds.Select(id => model.Fields.FirstOrDefault(f => f.ColumnId == id && f.DataType == "text" && f.StringArray is null && f.SqlIsRowVersion != true)).FirstOrDefault(f => f is not null);
        tokens.Add("hook_header_value", header is null ? $"query.data?.{key.WireName}?.toString()" : $"query.data?.{header.WireName} ?? query.data?.{key.WireName}?.toString()");
        tokens.Add("hook_revision_guard", version is null ? "" : "        const revision = context.expectedVersion;\n        if (!revision) throw new Error('Missing edit revision; reload before saving.');");
        tokens.Add("hook_commit_context", version is null ? "" : ", context: { recordKey: string; expectedVersion?: string }");
        tokens.Add("hook_patch_request", version is null ? "changes" : $"{{ ...changes, {version.WireName}: revision }}");
        tokens.Add("hook_revision_result", version is null ? "" : $", revision: saved.{version.WireName} ?? undefined");
    }
}
