using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
namespace CodeGenerator.Api.CodeGeneration.Engine;

public sealed record TemplateDefinition(string Id, string TemplatePath, string OutputPath);

public static class TemplateCatalog
{
    public static IReadOnlyList<TemplateDefinition> SectionList { get; } = Array.AsReadOnly(new TemplateDefinition[] {
        new("SG01","React/SectionList.sbn","client/src/modules/{{ module_key }}/sections/{{ section_component_name }}.tsx")
    });
    public static IReadOnlyList<TemplateDefinition> SectionCrud { get; } = Array.AsReadOnly(new TemplateDefinition[] {
        new("SG02","React/FormSchema.sbn","client/src/modules/{{ module_key }}/config/{{ section_form_name }}.schema.ts"),
        new("SG03","React/SectionCrudForm.sbn","client/src/modules/{{ module_key }}/form/{{ section_form_name }}.tsx")
    });
    // MPM ownership classification. These lists do not yet change the legacy renderer.
    public static bool IsPageTemplate(string id) => id is "R01" or "R04" or "R05" or "R06" or "R07" or "R08" or "R09" or "R13";
    public static IReadOnlyList<TemplateDefinition> SharedCrud => StandardCrud.Where(t => !IsPageTemplate(t.Id)).ToArray();
    public static IReadOnlyList<TemplateDefinition> PagePresentation => StandardCrud.Where(t => IsPageTemplate(t.Id)).ToArray();
    public static IReadOnlyList<TemplateDefinition> ModulePagePresentation => PagePresentation.Select(t => t.Id == "R01"
        ? t with { OutputPath = "client/src/modules/{{ module_key }}/ids/{{ entity_key }}.ts" } : t).ToArray();
    // One entry per output file. No module or baseline-specific template selection.
    public static IReadOnlyList<TemplateDefinition> StandardCrud { get; } = Array.AsReadOnly(new TemplateDefinition[]
    {
        new("B02", "Backend/Models.sbn", "server/ptsOffice.Api/Modules/{{ server_module_namespace }}/Models/{{ entity_name }}Models.cs"),
        new("R03", "React/Model.sbn", "client/src/modules/{{ module_key }}/model/{{ entity_name }}Model.ts"),
        new("R01", "React/Ids.sbn", "client/src/modules/{{ module_key }}/ids.ts"),
        new("R04", "React/FormSchema.sbn", "client/src/modules/{{ module_key }}/config/{{ entity_key }}.schema.ts"),
        new("R10", "React/Api.sbn", "client/src/modules/{{ module_key }}/data/{{ entity_key }}.api.ts"),
        new("R11", "React/Provider.sbn", "client/src/modules/{{ module_key }}/data/{{ entity_key }}.provider.ts"),
        new("R13", "React/Route.sbn", "client/src/modules/{{ module_key }}/data/{{ entity_key }}.route.ts"),
        new("R14", "React/Service.sbn", "client/src/modules/{{ module_key }}/data/{{ entity_key }}.service.ts"),
        new("B03", "Backend/Requests.sbn", "server/ptsOffice.Api/Modules/{{ server_module_namespace }}/Models/Requests/{{ entity_name }}Requests.cs"),
        new("B04", "Backend/RepositoryInterface.sbn", "server/ptsOffice.Api/Modules/{{ server_module_namespace }}/Data/I{{ entity_name }}Repository.cs"),
        new("B06", "Backend/ServiceInterface.sbn", "server/ptsOffice.Api/Modules/{{ server_module_namespace }}/Services/I{{ entity_name }}Service.cs"),
        new("R02", "React/Module.sbn", "client/src/modules/{{ module_key }}/module.ts"),
        new("R06", "React/ListPage.sbn", "client/src/modules/{{ module_key }}/pages/{{ entity_name }}List.tsx"),
        new("R07", "React/DetailPage.sbn", "client/src/modules/{{ module_key }}/pages/{{ entity_name }}Detail.tsx"),
        new("R08", "React/ListHook.sbn", "client/src/modules/{{ module_key }}/hooks/use{{ entity_name }}ListPage.ts"),
        new("R12", "React/Queries.sbn", "client/src/modules/{{ module_key }}/data/{{ entity_key }}.queries.ts"),
        new("B01", "Backend/Controller.sbn", "server/ptsOffice.Api/Modules/{{ server_module_namespace }}/Controllers/{{ server_module_namespace }}Controller.cs"),
        new("R05", "React/DetailForm.sbn", "client/src/modules/{{ module_key }}/form/{{ entity_name }}DetailForm.tsx"),
        new("R09", "React/DetailHook.sbn", "client/src/modules/{{ module_key }}/hooks/use{{ entity_name }}DetailPage.ts"),
        new("B08", "Backend/WriteRules.sbn", "server/ptsOffice.Api/Modules/{{ server_module_namespace }}/Services/{{ entity_name }}WriteRules.cs"),
        new("B09", "Backend/RequestReader.sbn", "server/ptsOffice.Api/Modules/{{ server_module_namespace }}/Infrastructure/{{ entity_name }}HttpRequestReader.cs"),
        new("B05", "Backend/Repository.sbn", "server/ptsOffice.Api/Modules/{{ server_module_namespace }}/Data/{{ entity_name }}Repository.cs"),
        new("B07", "Backend/Service.sbn", "server/ptsOffice.Api/Modules/{{ server_module_namespace }}/Services/{{ entity_name }}Service.cs")
    });
}
