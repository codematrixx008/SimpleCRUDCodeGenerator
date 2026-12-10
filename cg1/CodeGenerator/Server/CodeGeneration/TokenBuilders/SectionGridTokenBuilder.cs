using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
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
        tokens.Add("section_context_ids",plan.Definition.ContextBindings is { Length: > 0 } bindings ? RenderContextBindings(bindings) : "{ }");
        tokens.Add("section_context_only",plan.Definition.ContextBindings is {Length:>0} ? "true" : "false");
        tokens.Add("primary_key_wire",plan.OwnerModel.Fields.Single(f=>f.ColumnId==plan.OwnerModel.PrimaryKeyColumnId).WireName);
        tokens.Add("section_form_import",plan.FormName is string form ? $"import {{ {form} }} from '../form/{form}';" : "");
        tokens.Add("section_form_node",plan.FormName is string name ? $"  const formNode=session?< {name} key={{session.key}} source={{session.source}} owner={{owner}} onSaved={{()=>{{reset();refresh();}}}} onCancelled={{reset}} onStateChange={{stateChanged}}/>:null;".Replace("< ","<") : "  const formNode=null;");
        if (plan.Definition.Dependencies is {Length:>0}) AddDeclaredHostTokens(plan,tokens);
        return tokens;
    }
    // Render validated Designer context bindings using the original V1 expressions.
    private static string RenderContextBindings(IEnumerable<SectionContextBinding> bindings) => "{ " + string.Join(", ",bindings.Select(binding =>
        JsonSerializer.Serialize(binding.Name) + ":" + ((binding.ValueSource,binding.ValueType) switch {
            ("ParentKey","Int32") => "parentId",
            ("ParentKey","String") => "String(parentId)",
            ("ResolvedOwnerTypeId","Int32") => "typeId",
            _ => throw new InvalidOperationException("CG_REBUILD_SECTION_GRID: Invalid or duplicate context binding.")
        }))) + " }";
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
        // Only existing dialog props. Custom presentation is not emulated with CSS.
        if (p.Position != "Center" || p.Height is not null || !p.ShowCloseButton || !p.CloseOnEscape)
            throw new InvalidOperationException("CG_REBUILD_SECTION_GRID: Popup presentation requires unsupported positioning/height/close overrides. Use Center, Auto height, visible close button and Escape enabled; no generated CSS fallback.");
        tokens.Add("section_popup_width",JsonSerializer.Serialize($"min({p.Width}px,94vw)"));
        tokens.Add("section_popup_backdrop",p.CloseOnOutsideClick?"true":"false");
    }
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
        // A registered child has independent operation allowlists. Do not import a
        // Page's projection functions: its smaller form may omit valid child fields.
        var sharedPolicy = plan.OwnerModel.SharedWritePolicy;
        var symbol = model.EntityName;
        var constant = symbol.ToUpperInvariant();
        tokens.Add("section_projection_import", sharedPolicy is null ? $"import {{ project{symbol}Create, project{symbol}Patch }} from '../hooks/use{symbol}DetailPage';" :
            $"import type {{ {symbol}CreateRequest, {symbol}PatchRequest }} from '../model/{symbol}Model';");
        tokens.Add("section_create_schema_import", sharedPolicy is null ? "" : ", " + constant + "_CREATE_FIELDS");
        tokens.Add("section_validation_fields", sharedPolicy is null ? constant + "_FORM_FIELDS" : $"(mode === 'add' ? {constant}_CREATE_FIELDS : {constant}_FORM_FIELDS)");
        tokens.Add("section_default_import", sharedPolicy is null ? $"empty{symbol}, " : "");
        tokens.Add("section_initial_values", sharedPolicy is null ? $"empty{symbol}()" : "{}");
        tokens.Add("section_mode_writable", sharedPolicy is null ? "writableFields" : "operationWritableFields(mode)");
        tokens.Add("section_write_helpers", "");
        if (sharedPolicy is not null)
        {
            var visible = model.Fields.Where(f => f.FormCandidate).ToArray();
            string Names(IEnumerable<GenerationField> fields, IEnumerable<int> ids) => JsonSerializer.Serialize(fields.Where(f => ids.Contains(f.ColumnId)).Select(f => f.WireName).ToArray());
            var createSelected = Names(visible, sharedPolicy.CreateColumnIds);
            var updateSelected = Names(visible, sharedPolicy.UpdateColumnIds);
            var createAll = Names(plan.OwnerModel.Fields, sharedPolicy.CreateColumnIds);
            var updateAll = Names(plan.OwnerModel.Fields, sharedPolicy.UpdateColumnIds);
            var concurrency = plan.OwnerModel.Fields.SingleOrDefault(f => f.SqlIsRowVersion == true);
            var patchType = concurrency is null ? symbol + "PatchRequest" : $"Omit<{symbol}PatchRequest, '{concurrency.WireName}'>";
            var arrayFields = Names(plan.OwnerModel.Fields.Where(f => f.StringArray is not null), sharedPolicy.UpdateColumnIds);
            tokens["section_write_helpers"] = $$"""
                const createAllowed = {{createAll}} as readonly (keyof {{symbol}}FormValues)[];
                const updateAllowed = {{updateAll}} as readonly (keyof {{symbol}}FormValues)[];
                const arrayFields = {{arrayFields}} as readonly (keyof {{symbol}}FormValues)[];
                function operationWritableFields(mode: 'add' | 'edit'): readonly (keyof {{symbol}}FormValues)[] {
                  const selected = (mode === 'add' ? {{createSelected}} : {{updateSelected}}) as readonly (keyof {{symbol}}FormValues)[];
                  return writableFields.filter(key => selected.includes(key));
                }
                function project{{symbol}}Create(values: {{symbol}}FormValues): {{symbol}}CreateRequest {
                  return Object.fromEntries(createAllowed.filter(k => values[k] !== undefined).map(k => [k, values[k]])) as {{symbol}}CreateRequest;
                }
                function project{{symbol}}Patch(record: {{symbol}}Entity, next: {{symbol}}Entity): {{patchType}} {
                  return Object.fromEntries(updateAllowed.filter(k => next[k] !== undefined && (arrayFields.includes(k)
                    ? JSON.stringify(record[k]) !== JSON.stringify(next[k]) : !Object.is(record[k], next[k]))).map(k => [k, next[k]])) as {{patchType}};
                }
                """ + "\n";
            string Allowed(IEnumerable<int> ids) => $"{constant}_FORM_SCHEMA.filter(field => ({Names(visible, ids)} as readonly string[]).includes(field.ColumnName))";
            tokens["schema_validation_source"] = Allowed(sharedPolicy.UpdateColumnIds);
            tokens["schema_create_fields_export"] = $"export const {constant}_CREATE_FIELDS =\n  schemaToFieldDefinitions<{symbol}FormValues>({Allowed(sharedPolicy.CreateColumnIds)}{tokens["schema_validation_overrides"]});\n";
            // Only visible create fields can receive a UI initial value. Do not seed
            // an update-only field or any field absent from the independent form.
            var initial = visible.Where(f => sharedPolicy.CreateColumnIds.Contains(f.ColumnId)).Select(f => f.StringArray is not null ? $"{f.WireName}: []" :
                f.SqlDefaultExpression is not null && FormInitialValues.TryLiteral(f.DataType, f.SqlDataType, f.SqlDefaultExpression, out var value) ? $"{f.WireName}: {value}" : null).OfType<string>();
            tokens["section_initial_values"] = "{ " + string.Join(", ", initial) + " }";
        }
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
            tokens.Add("authored_form_controls", body.TrimStart());
        }
        return tokens;
    }
}
