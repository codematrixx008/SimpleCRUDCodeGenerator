using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Repositories;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Reviewed AddressAddEdit pilot. Both artifacts come from the same committed snapshot and use fixed output paths.</summary>
public sealed class DesignComponentGenerationService(FormSchemaReadRepository repository, BaselineSourceReader baseline)
{
    private static readonly IReadOnlyDictionary<int, (string Field, string Alias, string Component)> Fields =
        new Dictionary<int, (string, string, string)>
        {
            [83303] = ("addressType", "CMB", "BsComboboxControl"),
            [83304] = ("completeAddress", "TXA", "BsTextAreaControl"),
            [83305] = ("map", "CHK", "BsCheckboxControl")
        };
    private const string Prefix = "client/src/modules/addresses/";
    private static GenerationException Invalid(string text) => new("TARGET_NOT_REVIEWED", text);
    private static string Quote(string text) => TypeScriptLiteralSerializer.Quote(text);
    private static string Hash(string text) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text))).ToLowerInvariant();

    public async Task<RenderedArtifact> PreviewAsync(DesignGenerationRequest request, bool schema, CancellationToken ct)
    {
        if (request.RelatedSection)
        {
            var related = await RenderRelatedAsync(request, ct);
            return related.Artifacts.Single(a => a.RelativePath.StartsWith(related.SelectedPrefix, StringComparison.Ordinal) &&
                a.ArtifactType == (schema ? "FormSchema" : "FormTsx"));
        }
        var pair = await RenderPairAsync(request, ct);
        return pair.Single(artifact => artifact.ArtifactType == (schema ? "FormSchema" : "FormTsx"));
    }

    public async Task<ProjectGenerationResult> WorkspaceAsync(DesignGenerationRequest request, string? expectedFingerprint, CancellationToken ct)
    {
        if (request.RelatedSection) return await RelatedWorkspaceAsync(request, expectedFingerprint, ct);
        var pair = await RenderPairAsync(request, ct);
        var phone = pair.Any(a => a.RelativePath.StartsWith(PhoneAddEditGeneration.Prefix, StringComparison.Ordinal));
        var prefix = phone ? PhoneAddEditGeneration.Prefix : Prefix;
        var module = phone ? "phone-add-edit" : "address-add-edit";
        var schemaPath = pair.Single(a => a.ArtifactType == "FormSchema").RelativePath;
        var sourceSchema = prefix + (phone ? "config/phone.schema.ts" : "config/address.schema.ts");
        var crudHook = prefix + (phone ? "hooks/usePhoneSectionCrudForm.ts" : "hooks/useAddressSectionCrudForm.ts");
        var plan = pair.Select(artifact => new PlannedArtifact(
            new ArtifactDescriptor("design." + module + "." + artifact.ArtifactType, module, artifact.ArtifactType,
                artifact.RelativePath, artifact.RelativePath, null, true, BaselineBacked: false),
            "Generate", [], [], FileDependencies: artifact.ArtifactType == "FormTsx"
                ? [schemaPath, crudHook, sourceSchema]
                : [sourceSchema])).ToArray();
        var registry = new ArtifactRegistry();
        foreach (var item in plan) registry.Add(item.Artifact);
        var fingerprint = GenerationPlanner.Fingerprint(new { request, Output = pair.Select(a => new { a.RelativePath, a.ContentHash, a.MetadataFingerprint }) });
        if (expectedFingerprint is not null && expectedFingerprint != fingerprint)
            throw new GenerationException("STALE_PLAN", "Committed design or generated content changed. Rebuild the workspace preview.");
        return new(new(fingerprint, plan, [], [new("COMPONENT_BUILD_REQUIRED", "warning", "Compile and test the reviewed popup in the target before host integration.")]), pair);
    }

    private async Task<ProjectGenerationResult> RelatedWorkspaceAsync(DesignGenerationRequest request, string? expectedFingerprint, CancellationToken ct)
    {
        var related = await RenderRelatedAsync(request, ct);
        var artifacts = related.Artifacts;
        var registry = new ArtifactRegistry();
        var plan = artifacts.Select(a =>
        {
            var isRegistration = a.ArtifactType == "RelatedSectionRegistration";
            var isHost = a.ArtifactType == "RelatedSectionHost";
            var isDialog = a.ArtifactType == "RelatedSectionDialog";
            var isPhone = a.RelativePath.StartsWith(PhoneAddEditGeneration.Prefix, StringComparison.Ordinal);
            var module = isRegistration || isDialog ? "employee-related" : isPhone ? "phone-add-edit" : "address-add-edit";
            var prefix = isPhone ? PhoneAddEditGeneration.Prefix : Prefix;
            var dependencies = isRegistration ? artifacts.Where(x => x != a).Select(x => x.RelativePath).ToArray() :
                isDialog ? Array.Empty<string>() : isHost ? new[] {
                    RelatedSectionGeneration.DialogPath,
                    "client/src/framework/feedback/appConfirmation.tsx",
                    prefix + (isPhone ? "sections/PhoneNumbersSection.css" : "sections/PostalAddressesSection.css"),
                    prefix + (isPhone ? "form/PhoneSectionCrudForm.tsx" : "form/AddressSectionCrudForm.tsx"),
                    "client/src/framework/sections/sectionCrudForm.types.ts",
                    "client/src/framework/gridById/useOwnerSectionGrid.tsx" } : a.ArtifactType == "FormTsx" ? new[] { prefix + (isPhone ? "config/phoneAddEdit.schema.ts" : "config/addressAddEdit.schema.ts"),
                    prefix + (isPhone ? "hooks/usePhoneSectionCrudForm.ts" : "hooks/useAddressSectionCrudForm.ts"),
                    prefix + (isPhone ? "sections/PhoneNumbersSection.tsx" : "sections/PostalAddressesSection.tsx") } :
                new[] { prefix + (isPhone ? "config/phone.schema.ts" : "config/address.schema.ts") };
            var descriptor = new ArtifactDescriptor("design." + module + "." + (a.ArtifactType == "FormTsx" ? "HostFormTsx" : a.ArtifactType), module, a.ArtifactType,
                a.RelativePath, a.RelativePath, null, true, BaselineBacked: isRegistration || isHost);
            registry.Add(descriptor);
            return new PlannedArtifact(descriptor, "Generate", [], [], FileDependencies: dependencies);
        }).ToArray();
        var fingerprint = GenerationPlanner.Fingerprint(new { request, Output = artifacts.Select(a => new { a.RelativePath, a.ContentHash, a.MetadataFingerprint }) });
        if (expectedFingerprint is not null && expectedFingerprint != fingerprint) throw new GenerationException("STALE_PLAN", "Related section or editor changed. Rebuild preview.");
        return new(new(fingerprint, plan, [], [new("RELATED_BUILD_REQUIRED", "warning", "Review the Employee registration diff and compile the target before acceptance.")]), artifacts);
    }

    private async Task<RenderedArtifact[]> RenderPairAsync(DesignGenerationRequest request, CancellationToken ct)
    {
        var snapshot = await repository.LoadAsync(request.PageId, ct) ?? throw new GenerationException("PAGE_NOT_FOUND", "Saved design not found.");
        return RenderPair(snapshot, request);
    }

    internal RenderedArtifact[] RenderPair(FormSchemaSnapshot snapshot, DesignGenerationRequest request) => RenderPair(snapshot, request, false);

    internal RenderedArtifact[] RenderPair(FormSchemaSnapshot snapshot, DesignGenerationRequest request, bool hostCompatible)
    {
        var document = snapshot.Document;
        var scope = DesignLayoutScopeResolver.Resolve(document, request);
        if (scope.Design.PrimaryTableID == 8320)
            return PhoneAddEditGeneration.Render(snapshot, scope, request, baseline, hostCompatible);
        var props = document.AppLayoutProperties.ToDictionary(row => row.LayoutID, row => row.Settings);
        if (scope.Root.LayoutID != request.LayoutId || scope.Root.LayoutType != "Popup" || scope.Design.PrimaryTableID != 8330 ||
            !string.Equals(scope.Design.PageKey, "AddressAddEdit", StringComparison.OrdinalIgnoreCase) ||
            !props.TryGetValue(scope.Root.LayoutID, out var rootSettings) || !rootSettings.TryGetProperty("DesignPurpose", out var purpose) || purpose.GetString() != "AddEdit")
            throw Invalid("Only the reviewed AddressAddEdit popup is enabled for component preview.");
        var controls = scope.Sections.SelectMany(section => scope.Controls[section.LayoutID]).ToArray();
        if (controls.Length != Fields.Count || !controls.Select(row => row.ColumnID).OfType<int>().ToHashSet().SetEquals(Fields.Keys))
            throw Invalid("The Address CRUD hook requires Address Type, Complete Address and Map exactly once.");
        foreach (var row in controls)
        {
            if (row.LayoutType != "Control" || row.ColumnID is not int id || !Fields.TryGetValue(id, out var contract)) throw Invalid("Unsupported control.");
            var column = snapshot.Columns.SingleOrDefault(item => item.ColumnId == id);
            if (column is null || column.TableId != 8330 || column.FieldName != contract.Field || column.ControlType != contract.Alias ||
                !document.AppColumns.DbColumns.Any(item => item.ColumnID == id && item.TableID == 8330))
                throw Invalid("Address field metadata differs from the reviewed contract.");
            if (props.TryGetValue(row.LayoutID, out var settings) && settings.TryGetProperty("Label", out var label) && label.GetString() != column.ColumnHeader)
                throw Invalid("Placement label overrides require a reviewed component schema contract.");
        }
        foreach (var row in scope.Sections)
        {
            var section = document.AppSections.Single(item => item.SectionID == row.SectionID);
            if (section.SectionType != "Form" || section.GridID is not null || !section.IsVisible)
                throw Invalid("Only visible form sections are reviewed for this popup.");
        }
        // Reading the exact reviewed files checks the baseline archive hash. Runtime rules stay in the existing shared schema and CRUD hook.
        baseline.Read(Prefix + "config/address.schema.ts");
        baseline.Read(Prefix + "form/AddressSectionCrudForm.tsx");
        var names = controls.Select(row => Fields[row.ColumnID!.Value].Field).ToArray();
        // The reviewed BsDialogBox cannot express arbitrary placement, header or dismiss policies.
        // Do not silently generate an output that contradicts committed metadata.
        if (!hostCompatible && rootSettings.TryGetProperty("Presentation", out var presentation))
        {
            bool Flag(string key, bool fallback) => presentation.TryGetProperty(key, out var value) ? value.GetBoolean() : fallback;
            if ((presentation.TryGetProperty("Position", out var position) && position.GetString() != "Center") ||
                !Flag("ShowHeader", true) || !Flag("ShowCloseButton", true) || !Flag("ShowFooter", true) ||
                !Flag("CloseOnEscape", true) || Flag("CloseOnOutsideClick", false))
                throw Invalid("The reviewed runtime dialog supports centered placement, header, footer, close button, Escape and no outside dismissal. Other presentation settings remain Designer-only.");
        }
        var schemaContent = "// Generated visual field selection; shared Address validation remains authoritative.\n" +
            "import { ADDRESS_FORM_SCHEMA } from './address.schema';\n\n" +
            "export const ADDRESS_ADD_EDIT_SCHEMA = [\n" +
            string.Join("\n", names.Select(name => "  ADDRESS_FORM_SCHEMA.find(field => field.ColumnName === " + Quote(name) + ")!,")) + "\n] as const;\n";
        var popupContent = RenderPopup(scope, document, props, rootSettings);
        var fingerprint = Hash(JsonSerializer.Serialize(snapshot));
        RenderedArtifact Artifact(string type, string path, string content) => new(type, path, content, "generic-designer-v1", Hash(content), names.Length,
            null, null, fingerprint, [new("COMPONENT_BUILD_REQUIRED", "warning", "Compile and test against the target before host integration. Preview alone does not change workspace files.")]);
        if (hostCompatible) return [Artifact("FormSchema", Prefix + "config/addressAddEdit.schema.ts", schemaContent)];
        return [Artifact("FormSchema", Prefix + "config/addressAddEdit.schema.ts", schemaContent),
            Artifact("FormTsx", Prefix + "form/AddressAddEditPopup.tsx", popupContent)];
    }

    private async Task<RelatedSectionGeneration.Result> RenderRelatedAsync(DesignGenerationRequest request, CancellationToken ct)
    {
        var snapshots = await repository.LoadRelatedAsync(request.PageId, ct);
        return RelatedSectionGeneration.Render(snapshots, request, baseline, (snapshot, childRequest) => RenderPair(snapshot, childRequest, true));
    }

    private static int Width(JsonElement settings, string key, int fallback, int min, int max) =>
        settings.TryGetProperty(key, out var value) && value.TryGetInt32(out var width) && width >= min && width <= max ? width : fallback;
    private static string Placement(DesignerLayout row) => $"gridRow: '{row.RowNo ?? 1} / span {row.RowSpan ?? 1}', gridColumn: '{row.ColumnNo ?? 1} / span {row.ColSpan ?? 1}', minWidth: 0";
    private static string Tracks(int width) => $"repeat({width}, minmax(0, 1fr))";
    private static string RenderPopup(DesignLayoutScope scope, DesignerDocument document, IReadOnlyDictionary<int, JsonElement> props, JsonElement rootSettings)
    {
        var width = Width(rootSettings, "LayoutUnits", 12, 8, 12);
        var popupWidth = rootSettings.TryGetProperty("Presentation", out var presentation) ? Width(presentation, "Width", 800, 240, 2400) : 800;
        var height = presentation.ValueKind == JsonValueKind.Object && presentation.TryGetProperty("Height", out var heightValue) && heightValue.ValueKind == JsonValueKind.Number
            ? heightValue.GetInt32().ToString(System.Globalization.CultureInfo.InvariantCulture) : "undefined";
        var body = new StringBuilder();
        foreach (var row in scope.Sections)
        {
            var section = document.AppSections.Single(item => item.SectionID == row.SectionID);
            var inner = props.TryGetValue(row.LayoutID, out var settings) ? Width(settings, "SectionColumns", width, 1, 12) : width;
            body.AppendLine("            <fieldset style={{ " + Placement(row) + " }}>");
            body.AppendLine("              <legend>{" + Quote(section.SectionTitle) + "}</legend>");
            body.AppendLine("              <div style={{ display: 'grid', gridTemplateColumns: '" + Tracks(inner) + "', gap: 8 }}>");
            foreach (var control in scope.Controls[row.LayoutID])
            {
                var field = Fields[control.ColumnID!.Value];
                body.AppendLine("                <div style={{ " + Placement(control) + " }}>");
                body.AppendLine("                  <" + field.Component + " fieldName={" + Quote(field.Field) + "} disabled={blocked} />");
                body.AppendLine("                </div>");
            }
            body.AppendLine("              </div>\n            </fieldset>");
        }
        // All dynamic strings are serialized as TypeScript literals. No user-supplied executable code or file path.
        var template = """
            import { BsDialogBox, BsButtonControl, BsFieldScope, BsComboboxControl, BsTextAreaControl, BsCheckboxControl, useBsMessages } from 'my-bs-controls';
            import { ADDRESS_ADD_EDIT_SCHEMA } from '../config/addressAddEdit.schema';
            import { useAddressSectionCrudForm, type AddressCrudSessionProps } from '../hooks/useAddressSectionCrudForm';

            export type AddressAddEditPopupProps = AddressCrudSessionProps & { isOpen: boolean };

            export function AddressAddEditPopup(props: AddressAddEditPopupProps) {
              // Mount the CRUD session only while open; the host provides source and owner.
              return props.isOpen ? <AddressAddEditSession {...props} /> : null;
            }

            function AddressAddEditSession(props: AddressAddEditPopupProps) {
              const t = useBsMessages();
              const form = useAddressSectionCrudForm(props);
              const blocked = form.saving || form.loading || !form.loaded;
              return (
                <BsDialogBox isOpen title={ __GUD_TITLE__ } message="" buttonConfig={[]}
                  onClose={form.cancel} onCancel={form.cancel} onConfirm={() => { void form.save(); }} manageFocus wide closeDisabled={form.saving}>
                  <div style={ { width: '100%', maxWidth: __GUD_WIDTH__, minHeight: __GUD_HEIGHT__, marginInline: 'auto' } } aria-busy={form.loading || form.saving}>
                    {form.loading ? <p role="status">{t('LoadingAddress', 'Loading Address...')}</p> : form.loadError ? (
                      <div><p role="alert">{form.message}</p><BsButtonControl variant="secondary" type="button" onClick={form.retry}>{t('RetryLoad', 'Retry load')}</BsButtonControl></div>
                    ) : (
                      <BsFieldScope schema={ADDRESS_ADD_EDIT_SCHEMA} controls={ { layout: 'vertical' } }
                        form={ { form: form.validation, idPrefix: 'address-add-edit' } }>
                        <div style={ { display: 'grid', gridTemplateColumns: '__GUD_TRACKS__', gap: 12 } }>
            __GUD_BODY__
                        </div>
                      </BsFieldScope>
                    )}
                    {form.message && !form.loadError && <p role="alert">{form.message}</p>}
                    {(form.errors.entityId || form.errors.entityTypeId || form.errors.addressId) && <p role="alert">{form.errors.entityId || form.errors.entityTypeId || form.errors.addressId}</p>}
                    <div className="bs-address-crud-actions">
                      <BsButtonControl variant="secondary" type="button" disabled={form.saving} onClick={form.cancel}>{t('Cancel', 'Cancel')}</BsButtonControl>
                      <BsButtonControl variant="primary" type="button" disabled={blocked} onClick={() => { void form.save(); }}>{form.mode === 'add' ? 'Save Address' : 'Update Address'}</BsButtonControl>
                    </div>
                  </div>
                </BsDialogBox>
              );
            }
            """;
        return System.Text.RegularExpressions.Regex.Replace(template, "__GUD_(TITLE|WIDTH|HEIGHT|TRACKS|BODY)__", match => match.Groups[1].Value switch
        {
            "TITLE" => Quote(scope.Design.PageTitle),
            "WIDTH" => popupWidth.ToString(System.Globalization.CultureInfo.InvariantCulture),
            "HEIGHT" => height,
            "TRACKS" => Tracks(width),
            "BODY" => body.ToString().TrimEnd(),
            _ => throw new InvalidOperationException("Unknown template token.")
        }) + "\n";
    }
}
