using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Reviewed Employee related-section targets. Layout determines fields and geometry;
/// existing form sessions and section hosts retain CRUD ownership and presentation.</summary>
internal static class RelatedSectionGeneration
{
    internal const string DialogPath = "client/src/framework/sections/RelatedSectionDialog.tsx";
    internal const string EmployeePath = "client/src/modules/employee/form/EmployeeDetailForm.tsx";
    internal sealed record Result(RenderedArtifact[] Artifacts, string SelectedPrefix);
    private sealed record Target(int Grid, int Table, int Owner, string Module, string Entity, string Host, string FieldClass,
        string SectionKey, IReadOnlyDictionary<int, (string Field, string Control)> Fields)
    {
        public string Prefix => $"client/src/modules/{Module}/";
        public string FormName => Entity + "AddEditForm";
        public string SchemaName => Entity.ToUpperInvariant() + "_ADD_EDIT_SCHEMA";
        public string OldSchema => Entity.ToUpperInvariant() + "_FORM_SCHEMA";
        public string OldForm => Entity + "SectionCrudForm";
        public string SchemaFile => char.ToLowerInvariant(Entity[0]) + Entity[1..] + "AddEdit.schema";
        public string FormPath => Prefix + "form/" + FormName + ".tsx";
    }
    private static readonly Target[] Targets =
    [
        new(1005, 8320, 83202, "phoneNumbers", "Phone", "PhoneNumbersSection", "bs-phone-fields", "employee-phone-numbers",
            new Dictionary<int, (string, string)> { [83203] = ("phoneType", "BsComboboxControl"), [83204] = ("fullPhone", "BsInputControl"), [83205] = ("dial", "BsCheckboxControl"), [83206] = ("remarks", "BsInputControl") }),
        new(1006, 8330, 83302, "addresses", "Address", "PostalAddressesSection", "bs-address-fields", "postal-addresses",
            new Dictionary<int, (string, string)> { [83303] = ("addressType", "BsComboboxControl"), [83304] = ("completeAddress", "BsTextAreaControl"), [83305] = ("map", "BsCheckboxControl") })
    ];
    private static GenerationException Invalid(string message) => new("RELATED_TARGET_NOT_REVIEWED", message);
    private static string Hash(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s))).ToLowerInvariant();
    private static string Quote(string s) => TypeScriptLiteralSerializer.Quote(s);

    private static bool Flag(JsonElement value, string key, bool fallback)
    {
        if (value.ValueKind != JsonValueKind.Object || !value.TryGetProperty(key, out var flag)) return fallback;
        if (flag.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) throw Invalid($"Invalid {key}.");
        return flag.GetBoolean();
    }

    private static string HostOptions(JsonElement binding, JsonElement presentation)
    {
        int? Dimension(string key, int? fallback, int min)
        {
            if (presentation.ValueKind != JsonValueKind.Object || !presentation.TryGetProperty(key, out var value)) return fallback;
            if (key == "Height" && value.ValueKind == JsonValueKind.String && value.GetString() == "Auto") return null;
            if (value.ValueKind != JsonValueKind.Number || !value.TryGetInt32(out var size) || size < min || size > 2400)
                throw Invalid($"Invalid presentation {key}.");
            return size;
        }
        var position = presentation.ValueKind == JsonValueKind.Object && presentation.TryGetProperty("Position", out var pos) ? pos.GetString() : "Center";
        if (position is not ("Center" or "Right")) throw Invalid("Invalid popup position.");
        var options = new Dictionary<string, object?>
        {
            ["allowAdd"] = Flag(binding, "AllowAdd", true), ["allowEdit"] = Flag(binding, "AllowEdit", true),
            ["allowDelete"] = Flag(binding, "AllowDelete", true), ["width"] = Dimension("Width", 800, 240),
            ["position"] = position, ["showCloseButton"] = Flag(presentation, "ShowCloseButton", true),
            ["closeOnEscape"] = Flag(presentation, "CloseOnEscape", true), ["closeOnOutsideClick"] = Flag(presentation, "CloseOnOutsideClick", false)
        };
        if (Dimension("Height", null, 120) is int height) options["height"] = height;
        return JsonSerializer.Serialize(options);
    }

    private static RenderedArtifact RenderHost(Target target, BaselineSourceReader baseline, string fingerprint)
    {
        var path = target.Prefix + "sections/" + target.Host + ".tsx";
        var original = baseline.Read(path);
        using var stream = typeof(RelatedSectionGeneration).Assembly.GetManifestResourceStream("RelatedSections." + target.Host + ".tsx")
            ?? throw Invalid("Reviewed host source resource missing.");
        using var reader = new StreamReader(stream);
        var content = reader.ReadToEnd();
        return new("RelatedSectionHost", path, content, "related-section-v1", Hash(content), 0,
            original.Content, original.Hash, fingerprint, []);
    }

    internal static Result Render(IReadOnlyDictionary<int, FormSchemaSnapshot> snapshots, DesignGenerationRequest request,
        BaselineSourceReader baseline, Func<FormSchemaSnapshot, DesignGenerationRequest, RenderedArtifact[]> renderPair)
    {
        var parent = snapshots[request.PageId].Document;
        if (!parent.Revisions.TryGetValue(request.PageId.ToString(), out var revision) || revision != request.ExpectedRevision)
            throw new GenerationException("STALE_REVISION", "Reload the committed parent design before generation.");
        if (parent.AppPages.Single(p => p.PageID == request.PageId).PrimaryTableID != 8370)
            throw Invalid("Only the reviewed Employee related sections are supported.");
        var original = baseline.Read(EmployeePath);
        var registration = original.Content;
        var imports = new StringBuilder();
        var output = new List<RenderedArtifact>();
        var used = new HashSet<int>();
        var configuredHosts = new HashSet<string>(StringComparer.Ordinal);
        string? selected = null;
        foreach (var row in parent.AppLayoutProperties.OrderBy(p => p.LayoutID))
        {
            if (!row.Settings.TryGetProperty("RelatedGrid", out var binding) || !binding.TryGetProperty("AddEditDesignPageID", out var id)) continue;
            var placement = parent.AppLayoutMappings.Single(p => p.LayoutID == row.LayoutID);
            var section = parent.AppSections.Single(s => s.SectionID == placement.SectionID);
            var grid = parent.AppGrids.Single(g => g.GridID == section.GridID);
            var target = Targets.SingleOrDefault(t => t.Grid == grid.GridID && t.Table == grid.TableID)
                ?? throw Invalid("Choose existing runtime GridID 1005 or 1006. New GridIDs do not have registered SQL queries.");
            if (!used.Add(target.Grid)) throw Invalid("Only one placement per reviewed Employee related section is supported.");
            if (section.SectionType != "Grid" || binding.GetProperty("ParentColumnID").GetInt32() != 83701 || binding.GetProperty("RelatedColumnID").GetInt32() != target.Owner)
                throw Invalid("Owner relationship does not match the reviewed host.");
            if (target.Grid == 1006 && (!binding.TryGetProperty("OwnerTypeBinding", out var owner) || owner.GetProperty("RelatedColumnID").GetInt32() != 83402 || owner.GetProperty("EntityTypeCode").GetString() != "EMP"))
                throw Invalid("Address requires the EMP owner-type binding.");
            // Owner and refresh invariants remain mandatory. Action policy is passed to the host.
            foreach (var flag in new[] { "RequireSavedParent", "RefreshAfterSave", "RefreshAfterDelete" })
                if (!binding.TryGetProperty(flag, out var value) || value.ValueKind != JsonValueKind.True)
                    throw Invalid($"The reviewed runtime requires {flag}=true; owner and refresh safeguards cannot be disabled.");
            var mode = binding.TryGetProperty("EditorMode", out var editorMode) ? editorMode.GetString() : "popup";
            if (mode is not ("popup" or "inline" or "inline-outside")) throw Invalid("Unknown opening mode.");
            if (!snapshots.TryGetValue(id.GetInt32(), out var child) || child == snapshots[request.PageId]) throw Invalid("Missing independent Add/Edit design.");
            var childPage = child.Document.AppPages.Single(p => p.PageID == id.GetInt32());
            var childRoot = child.Document.AppLayoutMappings.Single(p => p.PageID == childPage.PageID && p.ParentLayoutID is null);
            var childRequest = new DesignGenerationRequest(childPage.PageID, childRoot.LayoutID, child.Document.Revisions[childPage.PageID.ToString()]);
            if (childPage.PrimaryTableID != target.Table) throw Invalid("Add/Edit design belongs to another table.");
            var scope = DesignLayoutScopeResolver.Resolve(child.Document, childRequest);
            var pair = renderPair(child, childRequest); // reuse reviewed metadata/field validation and schema rendering
            var schema = pair.Single(a => a.ArtifactType == "FormSchema");
            output.Add(schema);
            var rootSettings = child.Document.AppLayoutProperties.Single(p => p.LayoutID == childRoot.LayoutID).Settings;
            rootSettings.TryGetProperty("Presentation", out var presentation);
            var options = HostOptions(binding, presentation);
            var form = RenderForm(target, child.Document, scope, baseline, presentation);
            var fingerprint = Hash(JsonSerializer.Serialize(new { parent, child }));
            output.Add(new("FormTsx", target.FormPath, form, "related-section-v1", Hash(form), target.Fields.Count,
                null, null, fingerprint, [new("RELATED_BUILD_REQUIRED", "warning", "Existing section host owns the dialog; compile generated form in the target.")]));
            output.Add(RenderHost(target, baseline, fingerprint));
            imports.AppendLine($"import {{ {target.FormName} }} from '../../{target.Module}/form/{target.FormName}';");
            var pattern = $"<{target.Host}\\b[\\s\\S]*?/>";
            var matches = Regex.Matches(registration, pattern);
            if (matches.Count != 1) throw Invalid("Reviewed Employee registration anchor changed.");
            var block = matches[0].Value;
            if (!block.Contains("getSectionMetadata('" + target.SectionKey + "')") || !block.Contains("editorMode=\"popup\"")) throw Invalid("Unexpected reviewed host registration.");
            block = block.Replace("editorMode=\"popup\"", $"editorMode=\"{mode}\"\n                  FormComponent={{{target.FormName}}}\n                  relatedEditorOptions={{{options}}}");
            // Explicitly pass saved placement identities, while preserving the existing toolbar key contract.
            block = block.Replace("{...getSectionMetadata('" + target.SectionKey + "')}", $"appSectionId={{{section.SectionID}}}\n                  layoutId={{{placement.LayoutID}}}");
            // A disabled shell is rendered without mounting a child CRUD hook or owner query.
            var title = target.Grid == 1005 ? "Phone Numbers" : "Postal Addresses";
            var labelKey = target.Grid == 1005 ? "PhoneNumbers" : "PostalAddresses";
            var headers = parent.AppGridColumns.Where(c => c.GridID == grid.GridID && !c.IsHidden)
                .OrderBy(c => c.ColumnOrder).Select(c => "<th key={" + c.ColumnID + "}>{" + Quote(c.ColumnHeader) + "}</th>");
            var headerMarkup = string.Concat(headers);
            var placeholder = $"<BsSectionGrid title={{t({Quote(labelKey)}, {Quote(title)})}} sectionId={{{Quote(target.SectionKey)}}} " +
                $"appSectionId={{{section.SectionID}}} layoutId={{{placement.LayoutID}}} rows={{[]}} readOnly " +
                "renderGrid={() => <div aria-disabled=\"true\"><table className=\"table table-sm\"><thead><tr>" + headerMarkup +
                "</tr></thead></table><p role=\"status\">{t('SaveEmployeeFirst', 'Save Employee before adding related records.')}</p></div>} />";
            var conditional = "{employeeId && /^[1-9]\\d*$/.test(employeeId) ? (" + block + ") : (" + placeholder + ")}";
            registration = registration.Remove(matches[0].Index, matches[0].Length).Insert(matches[0].Index, conditional);
            configuredHosts.Add(target.Host);
            if (row.LayoutID == request.LayoutId) selected = target.Prefix;
        }
        if (selected is null) throw Invalid("Select a committed related section with a reviewed Add/Edit reference.");
        // Remove the old outer saved-owner gate only around the two reviewed hosts.
        // Unconfigured hosts keep their old gate; configured hosts use the disabled shell above.
        foreach (var target in Targets.Where(t => !configuredHosts.Contains(t.Host)))
        {
            var match = Regex.Match(registration, $"<{target.Host}\\b[\\s\\S]*?/>");
            if (!match.Success) throw Invalid("Reviewed owner gate anchor changed.");
            registration = registration.Remove(match.Index, match.Length).Insert(match.Index, "{employeeId && (" + match.Value + ")}");
        }
        const string ownerGate = "{employeeId && (";
        var start = registration.IndexOf(ownerGate + "\n              <>", StringComparison.Ordinal);
        if (start < 0) start = registration.IndexOf(ownerGate + "\r\n              <>", StringComparison.Ordinal);
        if (start < 0) throw Invalid("Reviewed Employee owner gate changed.");
        registration = registration.Remove(start, ownerGate.Length).Insert(start, "{(");
        registration = registration.Replace("  BsSectionForm,", "  BsSectionForm,\n  BsSectionGrid,");
        const string marker = "import { PhoneNumbersSection } from '../../phoneNumbers/sections/PhoneNumbersSection';";
        if (!registration.Contains(marker)) throw Invalid("Reviewed import anchor changed.");
        registration = registration.Replace(marker, marker + "\n" + imports.ToString().TrimEnd());
        using (var dialog = typeof(RelatedSectionGeneration).Assembly.GetManifestResourceStream("RelatedSections.RelatedSectionDialog.tsx")
            ?? throw Invalid("Related dialog adapter resource missing."))
        using (var reader = new StreamReader(dialog))
        {
            var content = reader.ReadToEnd();
            output.Add(new("RelatedSectionDialog", DialogPath, content, "related-section-v1", Hash(content), 0,
                null, null, Hash(JsonSerializer.Serialize(snapshots)), []));
        }
        output.Add(new("RelatedSectionRegistration", EmployeePath, registration, "related-section-v1", Hash(registration), used.Count,
            original.Content, original.Hash, Hash(JsonSerializer.Serialize(snapshots)), []));
        return new(output.ToArray(), selected);
    }

    private static string RenderForm(Target target, DesignerDocument document, DesignLayoutScope scope, BaselineSourceReader baseline, JsonElement presentation)
    {
        var original = baseline.Read(target.Prefix + "form/" + target.OldForm + ".tsx").Content;
        var settings = document.AppLayoutProperties.ToDictionary(p => p.LayoutID, p => p.Settings);
        int Units(int id, string key, int fallback) => settings.TryGetValue(id, out var props) && props.TryGetProperty(key, out var n) && n.TryGetInt32(out var value) && value is >= 1 and <= 12 ? value : fallback;
        static string Place(DesignerLayout row) => $"gridRow: '{row.RowNo ?? 1} / span {row.RowSpan ?? 1}', gridColumn: '{row.ColumnNo ?? 1} / span {row.ColSpan ?? 1}', minWidth: 0";
        var width = Units(scope.Root.LayoutID, "LayoutUnits", 12);
        var body = new StringBuilder();
        body.AppendLine($"<div className=\"{target.FieldClass}\" style={{{{ display: 'grid', gridTemplateColumns: 'repeat({width}, minmax(0, 1fr))', gap: 12 }}}}>");
        foreach (var row in scope.Sections)
        {
            var section = document.AppSections.Single(s => s.SectionID == row.SectionID);
            var inner = Units(row.LayoutID, "SectionColumns", width);
            body.AppendLine($"            <fieldset style={{{{ {Place(row)} }}}}>");
            body.AppendLine("              <legend>{" + Quote(section.SectionTitle) + "}</legend>");
            body.AppendLine($"              <div style={{{{ display: 'grid', gridTemplateColumns: 'repeat({inner}, minmax(0, 1fr))', gap: 8 }}}}>");
            foreach (var control in scope.Controls[row.LayoutID])
            {
                var field = target.Fields[control.ColumnID!.Value];
                body.AppendLine("                <div style={{ " + Place(control) + " }}><" + field.Control + " fieldName={" + Quote(field.Field) + "} disabled={blocked} /></div>");
            }
            body.AppendLine("              </div>\n            </fieldset>");
        }
        body.Append("          </div>");
        var match = Regex.Match(original, $"<div className=\"{target.FieldClass} app-section-fields\">[\\s\\S]*?</div>");
        if (!match.Success) throw Invalid("Reviewed form fields anchor changed.");
        // Keep existing session props, heading, owner, loading, retry, errors and actions unchanged.
        var form = original.Remove(match.Index, match.Length).Insert(match.Index, body.ToString());
        // Header is optional; CRUD actions must always remain reachable even when the footer is hidden.
        var css = target.Entity.ToLowerInvariant();
        if (!Flag(presentation, "ShowHeader", true))
            form = Regex.Replace(form, $"<div className=\"bs-{css}-crud-heading\">[\\s\\S]*?</div>", "");
        if (!Flag(presentation, "ShowFooter", true))
        {
            var actions = Regex.Match(form, $"<div className=\"bs-{css}-crud-actions\">[\\s\\S]*?</div>");
            if (!actions.Success) throw Invalid("Reviewed form actions anchor changed.");
            var inlineActions = actions.Value.Replace($"className=\"bs-{css}-crud-actions\"",
                $"className=\"bs-{css}-crud-actions\" role=\"group\" style={{{{ borderTop: 0 }}}}");
            form = form.Remove(actions.Index, actions.Length);
            const string loadingAnchor = "{form.loading ? (";
            var bodyStart = form.IndexOf(loadingAnchor, StringComparison.Ordinal);
            if (bodyStart < 0) throw Invalid("Reviewed form body anchor changed.");
            // With no footer, keep Save/Cancel in a body action row above the controls.
            form = form.Insert(bodyStart, inlineActions + "\n      ");
        }
        return form.Replace(target.OldForm, target.FormName).Replace(target.OldSchema, target.SchemaName)
            .Replace("../config/" + target.Entity.ToLowerInvariant() + ".schema", "../config/" + target.SchemaFile);
    }
}
