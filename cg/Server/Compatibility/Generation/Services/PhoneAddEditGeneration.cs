using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Reviewed Phone visual generation. The existing CRUD hook owns all record mutation and validation.</summary>
internal static class PhoneAddEditGeneration
{
    internal const string Prefix = "client/src/modules/phoneNumbers/";
    private static readonly IReadOnlyDictionary<int, (string Field, string Alias, string Component)> Fields =
        new Dictionary<int, (string, string, string)>
        {
            [83203] = ("phoneType", "CMB", "BsComboboxControl"),
            [83204] = ("fullPhone", "TEL", "BsInputControl"),
            [83205] = ("dial", "CHK", "BsCheckboxControl"),
            [83206] = ("remarks", "TXT", "BsInputControl")
        };
    private static GenerationException Invalid(string message) => new("TARGET_NOT_REVIEWED", message);
    private static string Quote(string text) => TypeScriptLiteralSerializer.Quote(text);
    private static string Hash(string text) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text))).ToLowerInvariant();

    internal static RenderedArtifact[] Render(FormSchemaSnapshot snapshot, DesignLayoutScope scope, DesignGenerationRequest request, BaselineSourceReader baseline, bool hostCompatible = false)
    {
        var document = snapshot.Document;
        var properties = document.AppLayoutProperties.ToDictionary(r => r.LayoutID, r => r.Settings);
        var root = properties[scope.Root.LayoutID];
        if (scope.Root.LayoutID != request.LayoutId || scope.Root.LayoutType != "Popup" ||
            scope.Design.PrimaryTableID != 8320 || !string.Equals(scope.Design.PageKey, "PhoneAddEdit", StringComparison.OrdinalIgnoreCase) ||
            !root.TryGetProperty("DesignPurpose", out var purpose) || purpose.GetString() != "AddEdit")
            throw Invalid("Only the reviewed PhoneAddEdit popup is supported for Phones.");
        var controls = scope.Sections.SelectMany(s => scope.Controls[s.LayoutID]).ToArray();
        if (controls.Length != Fields.Count || !controls.Select(r => r.ColumnID).OfType<int>().ToHashSet().SetEquals(Fields.Keys))
            throw Invalid("PhoneAddEdit must contain Phone Type, Phone Number, Dial and Remarks exactly once. Employee ownership is host-supplied.");
        foreach (var row in controls)
        {
            if (row.LayoutType != "Control" || row.ColumnID is not int id || !Fields.TryGetValue(id, out var field)) throw Invalid("Unsupported Phone control.");
            var column = snapshot.Columns.SingleOrDefault(c => c.ColumnId == id);
            if (column is null || column.TableId != 8320 || column.FieldName != field.Field || column.ControlType != field.Alias)
                throw Invalid("Phone metadata differs from the reviewed target contract.");
            if (properties.TryGetValue(row.LayoutID, out var settings) && settings.TryGetProperty("Label", out var label) && label.GetString() != column.ColumnHeader)
                throw Invalid("Placement label overrides are not reviewed for this component.");
        }
        baseline.Read(Prefix + "config/phone.schema.ts");
        baseline.Read(Prefix + "form/PhoneSectionCrudForm.tsx");
        baseline.Read(Prefix + "hooks/usePhoneSectionCrudForm.ts");
        var canvasWidth = root.TryGetProperty("LayoutUnits", out var units) ? units.GetInt32() : 12;
        var popupWidth = 800;
        var height = "undefined";
        if (root.TryGetProperty("Presentation", out var presentation))
        {
            bool Flag(string key, bool fallback) => presentation.TryGetProperty(key, out var value) ? value.GetBoolean() : fallback;
            if (!hostCompatible && ((presentation.TryGetProperty("Position", out var position) && position.GetString() != "Center") ||
                !Flag("ShowHeader", true) || !Flag("ShowCloseButton", true) || !Flag("ShowFooter", true) || !Flag("CloseOnEscape", true) || Flag("CloseOnOutsideClick", false)))
                throw Invalid("PhoneAddEdit requires the reviewed centered dialog presentation.");
            if (presentation.TryGetProperty("Width", out var width)) popupWidth = width.GetInt32();
            if (presentation.TryGetProperty("Height", out var h) && h.ValueKind == JsonValueKind.Number)
                height = h.GetInt32().ToString(System.Globalization.CultureInfo.InvariantCulture);
        }
        string Place(CodeGenerator.Api.Models.Designer.DesignerLayout row) => $"gridRow: '{row.RowNo ?? 1} / span {row.RowSpan ?? 1}', gridColumn: '{row.ColumnNo ?? 1} / span {row.ColSpan ?? 1}', minWidth: 0";
        var body = new StringBuilder();
        foreach (var row in scope.Sections)
        {
            var section = document.AppSections.Single(s => s.SectionID == row.SectionID);
            if (section.SectionType != "Form" || section.GridID is not null || !section.IsVisible) throw Invalid("PhoneAddEdit supports visible form sections only.");
            var inner = properties.TryGetValue(row.LayoutID, out var opts) && opts.TryGetProperty("SectionColumns", out var cols) ? cols.GetInt32() : canvasWidth;
            body.AppendLine("          <fieldset style={{ " + Place(row) + " }}>");
            body.AppendLine("            <legend>{" + Quote(section.SectionTitle) + "}</legend>");
            body.AppendLine("            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(" + inner + ", minmax(0, 1fr))', gap: 8 }}>");
            foreach (var control in scope.Controls[row.LayoutID])
            {
                var field = Fields[control.ColumnID!.Value];
                body.AppendLine("              <div style={{ " + Place(control) + " }}><" + field.Component + " fieldName={" + Quote(field.Field) + "} disabled={blocked} /></div>");
            }
            body.AppendLine("            </div>\n          </fieldset>");
        }
        var schema = "// Generated visual field selection; PHONE_FORM_SCHEMA retains validation and field definitions.\n" +
            "import { PHONE_FORM_SCHEMA } from './phone.schema';\n\nexport const PHONE_ADD_EDIT_SCHEMA = [\n" +
            string.Join("\n", controls.Select(r => "  PHONE_FORM_SCHEMA.find(field => field.ColumnName === " + Quote(Fields[r.ColumnID!.Value].Field) + ")!,")) + "\n] as const;\n";
        var template = """
            import { BsDialogBox, BsButtonControl, BsFieldScope, BsComboboxControl, BsInputControl, BsCheckboxControl, useBsMessages } from 'my-bs-controls';
            import { PHONE_ADD_EDIT_SCHEMA } from '../config/phoneAddEdit.schema';
            import { usePhoneSectionCrudForm, type PhoneCrudSessionProps } from '../hooks/usePhoneSectionCrudForm';

            export type PhoneAddEditPopupProps = PhoneCrudSessionProps & { isOpen: boolean };

            export function PhoneAddEditPopup(props: PhoneAddEditPopupProps) {
              if (!props.isOpen || !props.owner || !/^[1-9]\d*$/.test(props.owner.employeeId)) return null;
              return <PhoneAddEditSession {...props} />;
            }

            function PhoneAddEditSession(props: PhoneAddEditPopupProps) {
              const t = useBsMessages();
              const form = usePhoneSectionCrudForm(props);
              const blocked = form.loading || form.saving || !form.loaded;
              return <BsDialogBox isOpen title={ __TITLE__ } message="" buttonConfig={[]} wide manageFocus closeDisabled={form.saving}
                onClose={form.cancel} onCancel={form.cancel} onConfirm={() => { void form.save(); }}>
                <div style={{ width: '100%', maxWidth: __WIDTH__, minHeight: __HEIGHT__, marginInline: 'auto' }} aria-busy={form.loading || form.saving}>
                  {form.loading ? <p role="status">{t('LoadingPhone', 'Loading Phone...')}</p> : form.loadError ? (
                    <div><p role="alert">{form.message}</p><BsButtonControl variant="secondary" type="button" onClick={form.retry}>{t('RetryLoad', 'Retry load')}</BsButtonControl></div>
                  ) : <BsFieldScope schema={PHONE_ADD_EDIT_SCHEMA} controls={{ layout: 'vertical' }} form={{ form: form.validation, idPrefix: 'phone-add-edit' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '__TRACKS__', gap: 12 }}>
            __BODY__
                    </div>
                  </BsFieldScope>}
                  {form.message && !form.loadError && <p role="alert">{form.message}</p>}
                  {(form.errors.employeeId || form.errors.phoneId) && <p role="alert">{form.errors.employeeId || form.errors.phoneId}</p>}
                  <div className="bs-phone-crud-actions">
                    <BsButtonControl variant="secondary" type="button" disabled={form.saving} onClick={form.cancel}>{t('Cancel', 'Cancel')}</BsButtonControl>
                    <BsButtonControl variant="primary" type="button" disabled={blocked} onClick={() => { void form.save(); }}>{form.mode === 'add' ? 'Save Phone' : 'Update Phone'}</BsButtonControl>
                  </div>
                </div>
              </BsDialogBox>;
            }
            """;
        var tsx = System.Text.RegularExpressions.Regex.Replace(template, "__(TITLE|WIDTH|HEIGHT|TRACKS|BODY)__", match => match.Groups[1].Value switch
        {
            "TITLE" => Quote(scope.Design.PageTitle), "WIDTH" => popupWidth.ToString(System.Globalization.CultureInfo.InvariantCulture),
            "HEIGHT" => height, "TRACKS" => $"repeat({canvasWidth}, minmax(0, 1fr))", "BODY" => body.ToString().TrimEnd(),
            _ => throw new InvalidOperationException("Unknown generation token.")
        }) + "\n";
        var fingerprint = Hash(JsonSerializer.Serialize(snapshot));
        RenderedArtifact Artifact(string type, string path, string content) => new(type, path, content, "section-grid-v1", Hash(content), controls.Length,
            null, null, fingerprint, [new("PHONE_HOST_REVIEW_REQUIRED", "warning", "Phone popup generated. The existing owner-grid host requires explicit integration and target compilation; arbitrary new GridIDs are not registered runtime queries.")]);
        if (hostCompatible) return [Artifact("FormSchema", Prefix + "config/phoneAddEdit.schema.ts", schema)];
        return [Artifact("FormSchema", Prefix + "config/phoneAddEdit.schema.ts", schema),
            Artifact("FormTsx", Prefix + "form/PhoneAddEditPopup.tsx", tsx)];
    }
}
