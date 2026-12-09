// Static template smoke check only: does not invoke Scriban, .NET or the browser.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const ts=require(process.env.TSC_PATH ? path.resolve(path.dirname(process.env.TSC_PATH),'..','lib','typescript.js') : 'typescript');
const root=path.join(__dirname,'..');
const templates=path.join(root,'Server/Templates/StandardCrud/React');
const reference=path.join(require('./reference-roots.cjs').referenceRoot(),'client/src');
const tokens={section_popup_open:'<div className="bs-related-dialog-scope">',section_popup_close:'</div>',section_popup_width:'"min(800px,94vw)"',section_popup_backdrop:"false",section_context_ids:"{}",section_context_only:"false",entity_name:'Designation',entity_key:'designation',entity_constant:'DESIGNATION',module_key:'designation',section_component_name:'DesignationsSection',section_grid_id:'1100',primary_key_wire:'designationId',section_form_name:'DesignationSectionCrudForm',section_form_import:"import { DesignationSectionCrudForm } from '../form/DesignationSectionCrudForm';",section_form_node:'  const formNode=session?<DesignationSectionCrudForm key={session.key} source={session.source} owner={owner} onSaved={()=>{refresh();reset();}} onCancelled={reset} onStateChange={stateChanged}/>:null;',detail_child_context:'',detail_form_wrapper_open:'',detail_form_wrapper_close:'',detail_form_imports:"import { BsFieldScope, BsPageColumn, BsPageColumns, BsSectionForm, useBsMessages } from 'my-bs-controls';",hook_adapter_import:'',section_writable_fields:'["designationName","departmentId"]',section_read_fields:'["designationName","departmentId"]',section_revision_guard:'',section_patch_request:'changes',section_adapter_prop:'',detail_form_styles:'',detail_form_scope:'test',detail_form_sections:'<BsPageColumns layout="grid"><BsPageColumn span={12}><BsSectionForm title="Test" /></BsPageColumn></BsPageColumns>',schema_adapter_imports:'',schema_validation_import:'',schema_fields:'',schema_validation_overrides:'',schema_validation_source:'DESIGNATION_FORM_SCHEMA',schema_adapter_export:'',detail_parent_parameter:'',detail_related_parameter:', savedParentId',detail_related_type:'; savedParentId?: number',detail_adapter_import:'',detail_adapter_prop:'',detail_saved_parent_prop:' savedParentId={record.designationId}',detail_record_source:'record'};
function check(file,overrides={}){
  const text=fs.readFileSync(path.join(templates,file),'utf8'); const map={...tokens,...overrides};
  const source=text.replace(/\{\{\s*([a-z_][a-z0-9_]*)\s*\}\}/g,(_,key)=>{assert.ok(key in map,`${file}: missing token ${key}`);return map[key]});
  const result=ts.transpileModule(source,{fileName:file.replace('.sbn','.tsx'),reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
  const errors=result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error);
  assert.deepEqual(errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n')),[],file);
  // Static existence of direct framework imports from the expected owning module depth.
  for(const m of source.matchAll(/from ['"](\.\.\/\.\.\/\.\.\/framework\/[^'"]+)['"]/g)){
    const p=path.resolve(reference,'modules/designation/form',m[1]);
    assert.ok(['.ts','.tsx','/index.ts','/index.tsx'].some(ext=>fs.existsSync(p+ext)),`${file}: missing framework import ${m[1]}`);
  }
  console.log('PASS synthetic token substitution, TSX syntax and framework paths: '+file);
}
check('SectionList.sbn');check('SectionList.sbn',{section_form_import:'',section_form_node:'  const formNode=null;'});
check('SectionList.sbn',{section_context_ids:'{ country:parentId }',section_context_only:'true'});
check('SectionCrudForm.sbn');check('SectionCrudForm.sbn',{section_revision_guard:"        if(typeof record.rowVersion !== 'string' || !record.rowVersion) throw Error('Missing revision.');",section_patch_request:'{...changes,rowVersion:record.rowVersion}'});
check('FormSchema.sbn');check('DetailForm.sbn');check('DetailPage.sbn');
// D11: actual templates with synthetic token strings; native token construction remains a separate fixture.
for(const [id,field] of [[91002,'warehouseLabel'],[92002,'campusCaption']]){
 check('DetailForm.sbn',{detail_related_parameter:', savedParentId, savedParentDisplay',detail_related_type:'; savedParentId?: number; savedParentDisplay?: Partial<Record<number, string | null>>',detail_form_sections:`<BsPageColumns layout="grid"><BsPageColumn><SectionDesign parentId={savedParentId} ownerName={savedParentDisplay?.[${id}] ?? undefined}/></BsPageColumn></BsPageColumns>`});
 check('DetailPage.sbn',{detail_saved_parent_prop:` savedParentId={record.designationId} savedParentDisplay={{${id}: record.${field}}}`});
}
for(const kind of ['Phone','Address']){
 const name=kind+'SectionCrudForm';
 check('Authored'+kind+'Section.sbn',{section_component_name:kind+'Section',section_grid_id:kind==='Phone'?'1005':'1006',authored_form_import:`import { ${name}, type ${name}Props } from '../form/${name}';`,authored_form_default:name});
 check('Authored'+kind+'Form.sbn',{section_form_name:name,authored_control_imports:'BsPageColumns, BsPageColumn, BsSectionForm',authored_form_controls:'<div><BsPageColumns><BsPageColumn><BsSectionForm title="Test" /></BsPageColumn></BsPageColumns></div>'});
}

// Same declared templates for two independent metadata-derived technical shapes.
for (const [name,grid,context,owner,disc] of [['Shipment','1561','warehouseOwner','warehouseKey',null],['Enrollment','1661','campusKey','campusOwner','campusKind']]) {
 const comp=name+'RecordsSection',form=name+'EditSectionCrudForm',poly=disc!==null;
 const props=`{ parentId, ownerName, sectionId = 'records', title = 'Records', allowAdd = true, allowEdit = true, allowDelete = true, collapsible = true, defaultOpen = true, appSectionId, editorMode = 'popup', FormComponent = DefaultSectionForm }`;
 const ownerObject=`{ ${JSON.stringify(owner)}:ownerKey${poly?', '+JSON.stringify(disc)+':typeId':''} }`;
 const entry=poly?`export function ${comp}(props: ${comp}Props) { return <ResolvedOwnerSection {...props} typeId={1} ownerTypeName="Fixture"/>; }\nfunction ResolvedOwnerSection(${props.slice(0,-1)}, typeId, ownerTypeName }: ${comp}Props & {typeId:number; ownerTypeName:string}) { const ownerKey=String(parentId);`:`export function ${comp}(${props}: ${comp}Props) { const ownerKey=String(parentId);`;
 const common={section_component_name:comp,section_form_name:form,section_grid_id:grid,declared_css_prefix:'bs-'+name.toLowerCase()};
 check('DeclaredSectionList.sbn',{...common,declared_host_imports:`import { ${name}Service as RecordService } from '../data/${name}.service';\nimport { useDelete${name}Mutation as useDeclaredDelete } from '../data/${name}.queries';\nimport { empty${name} as emptyValues } from '../model/${name}Model';\nimport type { ${name}Entity as SectionEntity, ${name}Values as SectionValues } from '../model/${name}Model';`,declared_form_import:`import { ${form} as DefaultSectionForm, type ${form}Props as SectionFormProps } from '../form/${form}';`,declared_host_entry:entry,declared_factory_call:poly?'emptyValues(String(typeId),ownerKey)':'emptyValues(ownerKey)',section_context_ids:`{ ${JSON.stringify(context)}:String(parentId)${poly?', "campusType":typeId':''} }`,declared_service_get:poly?`RecordService.get(Number(id), {headers:ownerHeaders(${ownerObject})})`:'RecordService.get(Number(id))',declared_owner_match:`String(row[${JSON.stringify(owner)}])===ownerKey${poly?' && row['+JSON.stringify(disc)+']===typeId':''}`,declared_delete_payload:`{ id:Number(id), ${poly?'owner:'+ownerObject:'warehouseOwner:ownerKey'} }`,declared_form_owner:ownerObject.slice(0,-2)+', displayName:ownerName'+(poly?', ownerTypeName':'')+' }',declared_owner_key:poly?'`${typeId}:${ownerKey}`':'ownerKey'});
 check('DeclaredSectionCrudForm.sbn',{...common,declared_form_imports:`import { use${name}Session as useDeclaredForm, type ${name}SessionProps as SectionSessionProps } from '../hooks/use${name}Session';\nimport { ${name.toUpperCase()}_SCHEMA as DeclaredSchema } from '../config/${name}.schema';`,declared_owner_fields:JSON.stringify(poly?[owner,disc]:[owner]),declared_owner_error:`form.errors[${JSON.stringify(owner)}]`,declared_owner_label:poly?"(props.owner.ownerTypeName || 'Owner')+':'":"'Owner:'",declared_form_new_title:'"New record"',declared_form_edit_title:'"Edit record"',authored_control_imports:'BsPageColumns, BsPageColumn, BsSectionForm',authored_form_controls:'<div><BsPageColumns><BsPageColumn><BsSectionForm title="Fixture" /></BsPageColumn></BsPageColumns></div>'});
}
console.log('Scope: synthetic strings only; native token generation, type checking and runtime execution not tested.');
