using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

// Adopt legacy section binding and projection patterns, using only the shared fresh layout snapshot.
internal static class DetailHookTokenBuilder
{
    internal static void Build(GenerationMetadata model, IDictionary<string, string> tokens)
    {
        var fields = model.Fields.Where(f => f.FormSchema is not null && !f.IsPersistedPresentation).OrderBy(f => f.ColumnId).ToArray();
        var writable = fields.Where(f => f.FormCandidate).ToArray();
        var createFields = writable.Where(f => model.PageModule is null || model.PageModule.Policy.CreateColumnIds.Contains(f.ColumnId)).ToArray();
        var updateFields = writable.Where(f => model.PageModule is null || model.PageModule.Policy.UpdateColumnIds.Contains(f.ColumnId)).ToArray();
        var key = model.Fields.Single(f => f.ColumnId == model.PrimaryKeyColumnId);
        var version = model.Fields.SingleOrDefault(f => f.SqlIsRowVersion == true);
        var export = model.EntityName.ToUpperInvariant() + "_FORM_FIELDS";
        var lookup = fields.ToDictionary(f => f.ColumnId);
        var sections = model.FormLayout.Sections.Where(s => s.Visible && s.Related is null).OrderBy(s => s.SectionId).Select(s =>
        {
            var names = s.Controls.Where(c => lookup.ContainsKey(c.ColumnId)).OrderBy(c => c.ColumnId).Select(c => lookup[c.ColumnId].WireName).ToArray();
            return $"    {{ id: {JsonSerializer.Serialize(s.Name)}, fields: {export}.filter(f => ({JsonSerializer.Serialize(names)} as readonly string[]).includes(f.field)) }}";
        });
        tokens.Add("hook_sections", string.Join(",\n", sections));
        tokens.Add("hook_field_projection", string.Join(",\n", fields.Select(f => $"    {f.WireName}: record.{f.WireName}")));
        tokens.Add("hook_merge_projection", string.Concat(updateFields.Select(f => $", ...(values.{f.WireName} !== undefined ? {{ {f.WireName}: values.{f.WireName} }} : {{}})")));
        tokens.Add("hook_create_projection", string.Join(",\n", createFields.Select(f => $"    ...(values.{f.WireName} !== undefined ? {{ {f.WireName}: values.{f.WireName} }} : {{}})")));
        tokens.Add("hook_patch_projection", string.Join(",\n", updateFields.Select(f => f.StringArray is null
            ? $"    ...(!Object.is(record.{f.WireName}, next.{f.WireName}) && next.{f.WireName} !== undefined ? {{ {f.WireName}: next.{f.WireName} }} : {{}})"
            : $"    ...(next.{f.WireName} !== undefined && (record.{f.WireName}.length !== next.{f.WireName}.length || record.{f.WireName}.some((value, index) => value !== next.{f.WireName}[index])) ? {{ {f.WireName}: next.{f.WireName} }} : {{}})")));
        var header = model.SearchColumnIds.Select(id => model.Fields.FirstOrDefault(f => f.ColumnId == id && f.DataType == "text" && f.StringArray is null && f.SqlIsRowVersion != true)).FirstOrDefault(f => f is not null);
        tokens.Add("hook_header_value", header is null ? $"query.data?.{key.WireName}?.toString()" : $"query.data?.{header.WireName} ?? query.data?.{key.WireName}?.toString()");
        tokens.Add("hook_revision_guard", version is null ? "" : "        const revision = context.expectedVersion;\n        if (!revision) throw new Error('Missing edit revision; reload before saving.');");
        tokens.Add("hook_commit_context", version is null ? "" : ", context: { recordKey: string; expectedVersion?: string }");
        tokens.Add("hook_patch_request", version is null ? "changes" : $"{{ ...changes, {version.WireName}: revision }}");
        tokens.Add("hook_revision_result", version is null ? "" : $", revision: saved.{version.WireName} ?? undefined");
    }
}
