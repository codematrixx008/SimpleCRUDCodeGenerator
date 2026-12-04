using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

// Render independent artifacts with the ordinary model, existing controls, and existing child API.
internal static class SectionGridTokenBuilder
{
    internal static Dictionary<string,string> Common(GenerationMetadata model) => new(StringComparer.Ordinal) {
        ["entity_name"]=model.EntityName,["module_key"]=model.ModuleKey,["server_module_namespace"]=model.ServerModuleNamespace,
        ["entity_key"]=model.EntityKey,["entity_constant"]=model.EntityName.ToUpperInvariant()
    };
    internal static Dictionary<string,string> Component(SectionGenerationPlan plan)
    {
        var tokens=Common(plan.OwnerModel);
        tokens.Add("section_component_name",plan.Definition.ComponentName);
        AddPopupTokens(tokens,plan.Popup ?? new());
        tokens.Add("section_grid_id",plan.Definition.GridId.ToString(System.Globalization.CultureInfo.InvariantCulture));
        tokens.Add("section_context_ids",plan.Definition.ContextBindings is { Length: > 0 } bindings ? SectionContextBinding.Render(bindings) : "{ }");
        tokens.Add("section_context_only",plan.Definition.ContextBindings is {Length:>0} ? "true" : "false");
        tokens.Add("primary_key_wire",plan.OwnerModel.Fields.Single(f=>f.ColumnId==plan.OwnerModel.PrimaryKeyColumnId).WireName);
        tokens.Add("section_form_import",plan.FormName is string form ? $"import {{ {form} }} from '../form/{form}';" : "");
        tokens.Add("section_form_node",plan.FormName is string name ? $"  const formNode=session?< {name} key={{session.key}} source={{session.source}} owner={{owner}} onSaved={{()=>{{reset();refresh();}}}} onCancelled={{reset}} onStateChange={{stateChanged}}/>:null;".Replace("< ","<") : "  const formNode=null;");
        if (plan.Definition.Dependencies is {Length:>0}) AddDeclaredHostTokens(plan,tokens);
        return tokens;
    }
    private static string Import(SectionDependency d,string alias,bool type=false) =>
        $"import {(type?"type ":"")}{{ {d.Export} as {alias} }} from '../{System.IO.Path.ChangeExtension(d.Path,null)}';";
    private static string CssImport(SectionDependency d) => $"import '../{d.Path}';";
    private static GenerationField OwnerField(SectionGenerationPlan plan,int? id) => plan.OwnerModel.Fields.Single(f=>f.ColumnId==id);
    private static string Wire(GenerationField field) => JsonSerializer.Serialize(field.WireName);
    private static void AddDeclaredFormTokens(SectionGenerationPlan plan,Dictionary<string,string> tokens)
    {
        var deps=plan.Definition.Dependencies!;
        var factory=SectionDependency.Get(deps,"EmptyValues");
        var fields=new int?[]{factory.OwnerColumnID,factory.OwnerTypeColumnID}.OfType<int>().Select(id=>OwnerField(plan,id)).ToArray();
        tokens.Add("declared_form_imports",string.Join("\n",new[]{Import(SectionDependency.Get(deps,"FormHook"),"useDeclaredForm"),Import(SectionDependency.Get(deps,"FormSessionProps"),"SectionSessionProps",true),Import(SectionDependency.Get(deps,"FormSchema"),"DeclaredSchema"),CssImport(SectionDependency.Get(deps,"Stylesheet"))}));
        tokens.Add("declared_css_prefix",SectionDependency.Get(deps,"Stylesheet").CssPrefix!);
        tokens.Add("declared_owner_fields",JsonSerializer.Serialize(fields.Select(f=>f.WireName).ToArray()));
        tokens.Add("declared_owner_error",string.Join(" || ",fields.Append(OwnerField(plan,plan.OwnerModel.PrimaryKeyColumnId)).DistinctBy(f=>f.ColumnId).Select(f=>"form.errors["+Wire(f)+"]")));
        tokens.Add("declared_form_new_title",JsonSerializer.Serialize("New "+plan.FormModel!.PageTitle));
        tokens.Add("declared_form_edit_title",JsonSerializer.Serialize("Edit "+plan.FormModel!.PageTitle));
        tokens.Add("declared_owner_label",factory.OwnerTypeColumnID is null?"uiText('Owner', 'Owner')+':'":"(props.owner.ownerTypeName || uiText('Owner', 'Owner'))+':'");
    }
    private static void AddDeclaredHostTokens(SectionGenerationPlan plan,Dictionary<string,string> tokens)
    {
        var deps=plan.Definition.Dependencies!;
        var factory=SectionDependency.Get(deps,"EmptyValues");
        var owner=OwnerField(plan,factory.OwnerColumnID);
        var discriminator=factory.OwnerTypeColumnID is int typeColumn?OwnerField(plan,typeColumn):null;
        var poly=discriminator is not null;
        var imports=new List<string>{Import(SectionDependency.Get(deps,"EntityModel"),"SectionEntity",true),Import(SectionDependency.Get(deps,"FormValues"),"SectionValues",true),Import(factory,"emptyValues"),Import(SectionDependency.Get(deps,"RecordService"),"RecordService"),Import(SectionDependency.Get(deps,"DeleteMutation"),"useDeclaredDelete"),CssImport(SectionDependency.Get(deps,"Stylesheet"))};
        if(poly){imports.Add(Import(SectionDependency.Get(deps,"OwnerHeaders"),"ownerHeaders"));imports.Add("import { EntityTypeService } from '../../../framework/entities/entityType.service';");}
        tokens.Add("declared_host_imports",string.Join("\n",imports));
        tokens.Add("declared_css_prefix",SectionDependency.Get(deps,"Stylesheet").CssPrefix!);
        var form=plan.FormName ?? throw new InvalidOperationException("Declared host requires independent form.");
        tokens.Add("declared_form_import",$"import {{ {form} as DefaultSectionForm, type {form}Props as SectionFormProps }} from '../form/{form}';");
        var props=plan.Definition.ComponentName+"Props";
        var defaults="{ parentId, ownerName, sectionId = "+JsonSerializer.Serialize(plan.Definition.ComponentName)+", title = "+JsonSerializer.Serialize(plan.OwnerModel.PageTitle)+", allowAdd = true, allowEdit = true, allowDelete = true, collapsible = true, defaultOpen = true, appSectionId, editorMode = 'popup', FormComponent = DefaultSectionForm ";
        var entry="export function "+plan.Definition.ComponentName+"("+defaults+"}: "+props+") {\n    const ownerKey = String(parentId);";
        if(poly)
        {
            // Existing discriminator resolution wrapper, keyed inner editor; no business entity identity.
            entry="export function "+plan.Definition.ComponentName+"(props: "+props+") {\n"+"""
                const code = props.ownerType?.code ?? '';
                const [typeInfo, setTypeInfo] = useState<{code: string; id: number; name: string} | null>(null);
                const [lookupError, setLookupError] = useState('');
                useEffect(() => {
                    const controller = new AbortController();
                    setTypeInfo(null); setLookupError('');
                    void EntityTypeService.requireByCode(code, controller.signal).then(type => {
                        if (!controller.signal.aborted) setTypeInfo({code,id:type.entityTypeId,name:type.entityTypeName});
                    }).catch(cause => { if (!controller.signal.aborted) setLookupError(String(cause)); });
                    return () => controller.abort();
                }, [code]);
                if (!typeInfo || typeInfo.code !== code) return <section data-app-section-id={props.appSectionId}>{lookupError ? <p role="alert">{lookupError}</p> : <p role="status">Loading...</p>}</section>;
                return <ResolvedOwnerSection key={`${typeInfo.id}:${props.parentId}`} {...props} typeId={typeInfo.id} ownerTypeName={typeInfo.name}/>;
            }
            """+"\nfunction ResolvedOwnerSection("+defaults+", typeId, ownerTypeName }: "+props+" & {typeId: number; ownerTypeName: string}) {\n    const ownerKey = String(parentId);";
        }
        tokens.Add("declared_host_entry",entry);
        var ownerObject="{ "+Wire(owner)+":ownerKey"+(poly?", "+Wire(discriminator!)+":typeId":"")+" }";
        tokens.Add("declared_factory_call",poly?"emptyValues(String(typeId),ownerKey)":"emptyValues(ownerKey)");
        tokens.Add("declared_service_get",poly?"RecordService.get(Number(id), {headers:ownerHeaders("+ownerObject+")})":"RecordService.get(Number(id))");
        tokens.Add("declared_owner_match","String(row["+Wire(owner)+"]) === ownerKey"+(poly?" && row["+Wire(discriminator!)+"] === typeId":""));
        tokens.Add("declared_delete_payload","{ id:Number(id), "+JsonSerializer.Serialize(SectionDependency.Get(deps,"DeleteMutation").OwnerArgument)+":"+(poly?ownerObject:"ownerKey")+" }");
        tokens.Add("declared_form_owner",ownerObject[..^2]+", displayName:ownerName"+(poly?", ownerTypeName":"")+" }");
        tokens.Add("declared_owner_key",poly?"`${typeId}:${ownerKey}`":"ownerKey");
    }
    private static void AddPopupTokens(Dictionary<string,string> tokens, SectionPopupPresentation p)
    {
        // Reuse the scope selectors of legacy RelatedSectionDialog. Only validated values enter CSS/JSX.
        var css = ".bs-related-dialog-scope > .Bs-overlay > .Bs-dialog-box > .Bs-dialog-footer:empty { display:none; }";
        if (p.Position == "Right") css += ".bs-related-dialog-scope[data-position=Right] > .Bs-overlay { justify-content:flex-end; }";
        if (!p.ShowCloseButton) css += ".bs-related-dialog-scope[data-close-button=hide] > .Bs-overlay > .Bs-dialog-box > .Bs-dialog-header .modal-dialog-close { display:none; }";
        if (p.Height is int height) css += ".bs-related-dialog-scope > .Bs-overlay > .Bs-dialog-box { height:var(--bs-related-dialog-height,auto); }";
        var scope = "<div className=\"bs-related-dialog-scope\" data-position=" + JsonSerializer.Serialize(p.Position) + " data-close-button=" + JsonSerializer.Serialize(p.ShowCloseButton?"show":"hide");
        if (p.Height is int h) scope += " style={{'--bs-related-dialog-height':" + JsonSerializer.Serialize($"min({h}px,94vh)") + "} as import('react').CSSProperties}";
        if (!p.CloseOnEscape) scope += " onKeyDownCapture={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();}}}";
        // Scope each selector to this component instance to avoid changing other popup designs.
        var scopeName = "bs-related-dialog-" + GuidFreeScope(p);
        scope = scope.Replace("bs-related-dialog-scope",scopeName,StringComparison.Ordinal);
        css = css.Replace("bs-related-dialog-scope",scopeName,StringComparison.Ordinal);
        tokens.Add("section_popup_open",scope + "><style>{" + JsonSerializer.Serialize(css) + "}</style>");
        tokens.Add("section_popup_close","</div>");
        tokens.Add("section_popup_width",JsonSerializer.Serialize($"min({p.Width}px,94vw)"));
        tokens.Add("section_popup_backdrop",p.CloseOnOutsideClick?"true":"false");
    }
    private static string GuidFreeScope(SectionPopupPresentation p) => $"{p.Width}-{p.Height ?? 0}-{p.Position}-{(p.ShowCloseButton?1:0)}-{(p.CloseOnEscape?1:0)}-{(p.CloseOnOutsideClick?1:0)}";
    internal static Dictionary<string,string> Form(SectionGenerationPlan plan)
    {
        var model=plan.FormModel ?? throw new InvalidOperationException("Independent Add/Edit metadata required.");
        var tokens=Common(model);
        ReactTokenBuilder.Build(model,tokens);
        // Independent layout can place a persisted field not present in the owning
        // module's FormValues type. Render it explicitly from record, not in the
        // child validation schema typed against that owning module's writable form.
        tokens["schema_fields"] = string.Join("\n", model.Fields.Where(f => f.FormSchema is not null && !f.IsPersistedPresentation)
            .OrderBy(f => f.FormOrder).Select(f => "  " + JsonSerializer.Serialize(f.FormSchema) + ","));
        tokens["schema_validation_source"] = model.EntityName.ToUpperInvariant() + "_FORM_SCHEMA";
        DetailFormTokenBuilder.Build(model,tokens,independentForm:true);
        tokens.Add("section_form_name",plan.FormName!);
        tokens.Add("section_read_fields",JsonSerializer.Serialize(model.Fields.Where(f=>f.FormSchema is not null && !f.IsPersistedPresentation).Select(f=>f.WireName).ToArray()));
        tokens.Add("section_writable_fields",JsonSerializer.Serialize(model.Fields.Where(f=>f.FormCandidate).Select(f=>f.WireName).ToArray()));
        tokens.Add("section_adapter_prop",tokens["hook_adapter_import"].Length==0?"":",fieldAdapters:"+model.EntityName.ToUpperInvariant()+"_FIELD_ADAPTERS");
        var version=plan.OwnerModel.Fields.SingleOrDefault(f=>f.SqlIsRowVersion==true);
        tokens.Add("section_revision_guard",version is null?"":$"        if(typeof record.{version.WireName} !== 'string' || !record.{version.WireName}) throw Error('Missing record revision.');");
        tokens.Add("section_patch_request",version is null?"changes":$"{{ ...changes,{version.WireName}:record.{version.WireName} }}");
        if (plan.Definition.Dependencies is {Length:>0})
        {
            if(tokens["hook_adapter_import"].Length>0) throw new InvalidOperationException("Declared form adapter contract is not represented; use existing compatible hook/schema or declare supported contract before generation.");
            AddDeclaredFormTokens(plan,tokens);
        }
        if (plan.Definition.Dependencies is {Length:>0})
        {
            // The same schema/control renderer supplies geometry; the existing hook still owns all CRUD.
            var imports = tokens["detail_form_imports"].Split('\n')[0];
            tokens.Add("authored_control_imports", imports[(imports.IndexOf('{')+1)..imports.IndexOf('}')].Trim().Replace("BsFieldScope, ", "").Replace(", useBsMessages", ""));
            var body = tokens["detail_form_sections"].Replace("disabled || ownerFields.has(", "blocked || ownerFields.has(").Replace("disabled={disabled}", "disabled={blocked}");
            var key = model.Fields.Single(f=>f.ColumnId == model.PrimaryKeyColumnId);
            body = body.Replace($"record?.{key.WireName} == null ? '' : String(record.{key.WireName})", "form.recordId ?? ''");
            tokens.Add("authored_form_controls", "<div className=" + JsonSerializer.Serialize(tokens["detail_form_scope"]) + ">"+tokens["detail_form_styles"]+"<BsPageColumns layout=\"grid\">\n"+body+"\n</BsPageColumns></div>");
        }
        return tokens;
    }
}
