using CodeGenerator.Api.Controllers;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Projects;

internal static class DneSourceProjectionChecks
{
    public static void Run()
    {
        const string phone = "client/src/modules/phoneNumbers/sections/PhoneNumbersSection.tsx";
        const string form = "client/src/modules/phoneNumbers/form/PhoneSectionCrudForm.tsx";
        const string unrelated = "client/src/modules/employee/form/EmployeeDetailForm.tsx";
        var owner = new DesignerCatalogEntry(1200, "Phones", "Phones", "phoneNumbers", 8320, true, 1, true, 900120, "Page", "Main");
        var component = new DesignerCatalogEntry(2200, "Phone section", "Phone section", "phoneSection", 8320, false, 1, true, 900220, "Component", "Custom", 1200, "PhoneNumbersSection", 2201);
        var popup = new DesignerCatalogEntry(2201, "Phone form", "Phone form", "phoneSectionCrudForm", 8320, false, 1, true, 900221, "Popup", "AddEdit");
        var entries = new[] { owner, component, popup };
        var artifacts = new Dictionary<string, ManifestArtifact>();
        foreach (var path in new[] { phone, form, unrelated, "client/src/app/i18n/locales/en/common.json" })
        {
            var id = "base." + artifacts.Count;
            artifacts[id] = new(id, path, "hash", "hash", "BaseCopy", "plan");
        }
        var manifest = new WorkspaceManifest(1, "fixture", WorkspaceTargetContract.BaseProject, artifacts);
        var moduleFiles = DesignerSourceProjection.Resolve(owner, entries, manifest);
        if (!moduleFiles.Any(f => f.RelativePath == phone && f.Ownership == "BaseCopy") || moduleFiles.Any(f => f.RelativePath == unrelated || f.RelativePath.Contains("common.json"))) throw new Exception("DNE owner source containment failed");
        var definition = DesignerSourceProjection.Resolve(component, entries, manifest);
        if (definition.Length != 1 || definition[0].RelativePath != phone || definition[0].Ownership != "BaseCopy") throw new Exception("DNE component source identity failed");
        if (!DesignerSourceProjection.Resolve(popup, entries, manifest).Any(f => f.RelativePath == form)) throw new Exception("DNE canonical form source failed");
        if (DesignerSourceProjection.Resolve(component with { OwningModulePageID = 999 }, entries.Where(e => e.PageID != component.PageID).Append(component with { OwningModulePageID = 999 }).ToArray(), manifest).Length != 0) throw new Exception("DNE missing owner guard failed");
        Console.WriteLine("PASS DNE read-only source ownership and path projection");
    }
}
