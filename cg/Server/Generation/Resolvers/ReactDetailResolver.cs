using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Generation.Resolvers;

public sealed class ReactDetailResolver(TypeScriptModelResolver modelResolver, ReactListTargetProvider registrations)
{
    public ReactDetailGenerationModel Resolve(FormSchemaSnapshot snapshot, GenerationRequest request, ResolvedModuleContract? standard = null, FormTsxGenerationModel? resolvedForm = null)
    {
        // Reuse the saved Detail hierarchy and full API model validation; no List artifact or Grid query is required.
        var model = modelResolver.Resolve(snapshot, request, standard);
        var target = standard?.Registration ?? registrations.Resolve(model.Target.TableId);
        var document = snapshot.Document;
        var page = document.AppPages.Single(p => p.PageID == request.PageId);
        if (page.PageID != target.PageId || page.PageKey != target.ModuleKey || request.ChildTabId != target.DetailTabId ||
            model.Target.ModuleName != target.ModuleName)
            throw new GenerationException("DETAIL_REGISTRATION_MISMATCH", "Select the original registered Detail page and tab.");
        var child = document.AppLayoutMappings.Single(p => p.TabID == request.ChildTabId && p.LayoutType == "Tab");
        var tab = document.AppTabs.ChildTabs.Single(t => t.TabID == request.ChildTabId);
        if (tab.GridID is not null)
            throw Incompatible("The reviewed Detail page does not have a page-level grid.");
        var module = target.ModuleName;
        var lowerName = char.ToLowerInvariant(module[0]) + module[1..];
        var sectionName = lowerName + "-detail";
        var children = document.AppLayoutMappings.Where(p => p.ParentLayoutID == child.LayoutID).ToArray();
        if (standard is not null)
        {
            var form = resolvedForm ?? throw Incompatible("Resolve the committed form layout before the standard Detail page.");
            if (form.Target.SchemaExport != standard.FormSchema.SchemaExport ||
                !children.Select(c => c.LayoutID).ToHashSet().SetEquals(form.Sections.Select(s => s.LayoutId)))
                throw Incompatible("Detail sections differ from the resolved form layout.");
            var key = model.Target.EntityFields.Single(f => f.ColumnId == target.RowIdColumnId).FieldName;
            return new(module, lowerName + "Binding", sectionName,
                target.RelativePath[..target.RelativePath.LastIndexOf('/')] + "/" + module + "Detail.tsx",
                form.Sections.Sum(s => s.Controls.Count), AdaptersExport: standard.FormSchema.AdaptersExport, RecordKey: key, Standard: true, HasRowVersion: model.Target.HasRowVersion);
        }
        if (children.Length != 1 || children[0].LayoutType != "Section")
            throw Incompatible("The existing Detail hook binds a single form section. Additional sections require a reviewed hook contract.");
        var placement = children[0];
        var section = document.AppSections.SingleOrDefault(s => s.SectionID == placement.SectionID);
        if (section is null || section.SectionName != sectionName || section.SectionType != "Form" || !section.IsVisible || section.GridID is not null)
            throw Incompatible("The existing Detail hook requires its original visible form section identity.");
        var controls = document.AppLayoutMappings.Where(p => p.ParentLayoutID == placement.LayoutID).ToArray();
        var expected = model.Target.FormFields.Select(f => f.ColumnId).ToHashSet();
        if (controls.Any(c => c.LayoutType != "Control" || c.ColumnID is null) || controls.Length != expected.Count ||
            !expected.SetEquals(controls.Select(c => c.ColumnID!.Value)))
            throw Incompatible("Selected fields differ from the existing Detail hook binding. Review the hook before generating this page.");
        return new(module, lowerName + "Binding", sectionName,
            target.RelativePath[..target.RelativePath.LastIndexOf('/')] + "/" + module + "Detail.tsx", controls.Length);
    }

    private static GenerationException Incompatible(string message) => new("DETAIL_BINDING_MISMATCH", message);
}
