using Scriban.Runtime;

namespace CodeGenerator.Api.CodeGeneration.Engine;

// Only registered implementation fragments, never output artifacts or user paths.
internal enum PartialTemplateId
{
    PageColumns, PageColumn, SectionForm, ChildTab, RelatedSection, FieldControl,
    PersistedControl, RadioOption, RadioGroup, ReviewControl,
    SectionFormNode, DeclaredHostEntry, SectionWriteHelpers, ModelField, HookProjection,
    DtoProperty, RequestProperty, PatchParameter, RepositoryPresenceAware,
    PhoneNormalization, ExactReader, ArrayReader, ArrayRules,
    SectionRevisionGuard, SchemaAdapters, HookSectionBindings, RepositoryReferenceCheck, JsonObjectValidation, RepositoryChoiceChecks, RepositoryReferenceMethod
}

internal sealed class PartialTemplateRenderer(string serverRoot, CancellationToken ct)
{
    // Request-local snapshot: repeated use of a fragment is consistent within
    // a render operation, but a new operation reads editable templates anew.
    private readonly Dictionary<PartialTemplateId, string> templates = new();

    internal string Render(PartialTemplateId id, params (string Name, object Value)[] fields)
    {
        ct.ThrowIfCancellationRequested();
        var globals = Context(fields);
        if (!templates.TryGetValue(id, out var template))
        {
            var relative = RelativePath(id);
            var file = new FileInfo(Path.Combine(serverRoot, "Templates", "StandardCrud", "Partials", relative));
            if (!file.Exists || file.Length > 256_000)
                throw new InvalidOperationException("Missing/oversized partial template: " + relative);
            template = File.ReadAllText(file.FullName);
            templates.Add(id, template);
        }
        // Partials have no trailing separator; the caller owns line placement.
        return ScribanRenderer.Render(template, "Partials/" + RelativePath(id), globals, ct).TrimEnd('\n');
    }

    internal static ScriptObject Context(params (string Name, object Value)[] fields)
    {
        var context = new ScriptObject();
        var names = new HashSet<string>(StringComparer.Ordinal);
        foreach (var (name, value) in fields)
        {
            if (!names.Add(name)) throw new InvalidOperationException("Duplicate partial field: " + name);
            // No reflection over the metadata model or arbitrary object import.
            if (value is not (string or int or bool or ScriptArray or ScriptObject))
                throw new InvalidOperationException("Unsupported partial field type: " + name);
            context.SetValue(name, value, true);
        }
        return context;
    }

    internal static ScriptArray Collection(IEnumerable<ScriptObject> items)
    {
        var result = new ScriptArray();
        foreach (var item in items) result.Add(item);
        return result;
    }

    internal static string RelativePath(PartialTemplateId id) => id switch
    {
        PartialTemplateId.PageColumns => "React/Layouts/PageColumns.sbn",
        PartialTemplateId.PageColumn => "React/Layouts/PageColumn.sbn",
        PartialTemplateId.SectionForm => "React/Layouts/SectionForm.sbn",
        PartialTemplateId.ChildTab => "React/Layouts/ChildTab.sbn",
        PartialTemplateId.RelatedSection => "React/Sections/RelatedSection.sbn",
        PartialTemplateId.FieldControl => "React/Controls/FieldControl.sbn",
        PartialTemplateId.PersistedControl => "React/Controls/PersistedControl.sbn",
        PartialTemplateId.RadioOption => "React/Controls/RadioOption.sbn",
        PartialTemplateId.RadioGroup => "React/Controls/RadioGroup.sbn",
        PartialTemplateId.ReviewControl => "React/Controls/ReviewControl.sbn",
        PartialTemplateId.SectionFormNode => "React/Sections/SectionFormNode.sbn",
        PartialTemplateId.DeclaredHostEntry => "React/Sections/DeclaredHostEntry.sbn",
        PartialTemplateId.SectionWriteHelpers => "React/Sections/SectionWriteHelpers.sbn",
        PartialTemplateId.ModelField => "React/Model/ModelField.sbn",
        PartialTemplateId.HookProjection => "React/Hooks/HookProjection.sbn",
        PartialTemplateId.DtoProperty => "Backend/DtoProperty.sbn",
        PartialTemplateId.RequestProperty => "Backend/RequestProperty.sbn",
        PartialTemplateId.PatchParameter => "Backend/PatchParameter.sbn",
        PartialTemplateId.RepositoryPresenceAware => "Backend/RepositoryPresenceAware.sbn",
        PartialTemplateId.PhoneNormalization => "Backend/PhoneNormalization.sbn",
        PartialTemplateId.ExactReader => "Backend/ExactReader.sbn",
        PartialTemplateId.ArrayReader => "Backend/ArrayReader.sbn",
        PartialTemplateId.ArrayRules => "Backend/ArrayRules.sbn",
        PartialTemplateId.SectionRevisionGuard => "React/Sections/SectionRevisionGuard.sbn",
        PartialTemplateId.SchemaAdapters => "React/Model/SchemaAdapters.sbn",
        PartialTemplateId.HookSectionBindings => "React/Hooks/HookSectionBindings.sbn",
        PartialTemplateId.RepositoryReferenceCheck => "Backend/RepositoryReferenceCheck.sbn",
        PartialTemplateId.JsonObjectValidation => "Backend/JsonObjectValidation.sbn",
        PartialTemplateId.RepositoryChoiceChecks => "Backend/RepositoryChoiceChecks.sbn",
        PartialTemplateId.RepositoryReferenceMethod => "Backend/RepositoryReferenceMethod.sbn",
        _ => throw new InvalidOperationException("Unknown partial template ID.")
    };
}
