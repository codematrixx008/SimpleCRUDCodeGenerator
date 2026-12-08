// Manual-token rendering of the actual R09 template; mock hook environment, not native Scriban or React runtime.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const read = p => fs.readFileSync(p, 'utf8');
const root = 'Server/Templates/StandardCrud/React/';
const render = (text, tokens) => text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => { assert(Object.hasOwn(tokens,k), k); return tokens[k]; });
const json = x => JSON.parse(JSON.stringify(x));
const source=read('Server/CodeGeneration/TokenBuilders/DetailHookTokenBuilder.cs');
for(const s of ['model.FormLayout.Sections','OrderBy(s => s.SectionId)','OrderBy(c => c.ColumnId)','f.FormSchema is not null','f.FormCandidate','context.expectedVersion','saved.{version.WireName}','Object.is','!== undefined']) assert(source.includes(s),s);
assert(!source.includes('Geometry'));
const builder=read('Server/CodeGeneration/Metadata/GenerationMetadataBuilder.cs');
assert(builder.includes('formCandidate = formCandidate && schema is not null'));
assert(builder.includes('D029 R09') && builder.includes('D030 R09'));
assert(read('Server/CodeGeneration/Metadata/FormInitialValues.cs').includes('Regex.IsMatch'));
(async()=>{
for(const [entity,key] of [['Department','id'],['Grade','gradeKey']]) for(const versioned of [false,true]){
 const lower=entity.toLowerCase(), constant=entity.toUpperCase(), writable=['name','enabled','quantity','city'], bindable=[...writable,'readOnlyCode'];
 const tokens={hook_adapter_import:'',hook_adapter_binding:'',entity_name:entity,entity_key:lower,entity_constant:constant,primary_key_wire:key,page_label_key_json:'"TitleKey"',page_title_json:'"Title"',module_title_json:'"Record Title"',hook_sections:`    { id: "main", fields: ${constant}_FORM_FIELDS.filter(f => (["name", "readOnlyCode"] as readonly string[]).includes(f.field)) },\n    { id: "extra", fields: ${constant}_FORM_FIELDS.filter(f => (["enabled", "quantity", "city"] as readonly string[]).includes(f.field)) }`,hook_field_projection:bindable.map(f=>`    ${f}: record.${f}`).join(',\n'),hook_merge_projection:writable.map(f=>`, ${f}: values.${f}`).join(''),hook_create_projection:writable.map(f=>`    ...(values.${f} !== undefined ? { ${f}: values.${f} } : {})`).join(',\n'),hook_patch_projection:writable.map(f=>`    ...(!Object.is(record.${f}, next.${f}) && next.${f} !== undefined ? { ${f}: next.${f} } : {})`).join(',\n'),hook_header_value:'query.data?.name',hook_revision_guard:versioned?"        const revision = context.expectedVersion;\n        if (!revision) throw new Error('Missing edit revision; reload before saving.');":'',hook_commit_context:versioned?', context: { recordKey: string; expectedVersion?: string }':'',hook_patch_request:versioned?'{ ...changes, rowVersion: revision }':'changes',hook_revision_result:versioned?', revision: saved.rowVersion ?? undefined':''};
 const code=render(read(root+'DetailHook.sbn'),tokens);
 const transpile=ts.transpileModule(code,{fileName:'hook.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert(!transpile.diagnostics.some(x=>x.category===ts.DiagnosticCategory.Error));
 const old={ [key]:5,name:'Old',enabled:true,quantity:4,city:'Pune',readOnlyCode:'LOCK',hiddenValue:'secret',...(versioned?{rowVersion:'remote-V2'}:{})};
 const accepted={...old,name:'New',enabled:false,quantity:0,city:null,...(versioned?{rowVersion:'accepted-V3'}:{})};
 let page={recordId:'5',scopeKey:'scope-a'}, updateError=false, options, actions, pending, queryArgs, navigation=[], created=[], saves=[], creates=[];
 const feedback={success:()=>{},invalid:()=>{},failed:()=>{}};
 const form={isDirty:true,saving:false,save:async()=>true,discard:()=>true};
 const bs={ActionId:{Save:'save',BackToList:'back'},bsStandardAction:(id,c)=>({id,...c}),useBsEntityCreate:o=>(options=o,form),useBsMessages:()=>((_,f)=>f),useBsPageActions:a=>{actions=a;},useBsPageContext:()=>page,useBsPageHeader:()=>{},useBsPendingPage:(k,p)=>{pending={k,p};}};
 const modules={react:{useRef:v=>({current:v})},'my-bs-controls':bs,'../../../framework/feedback/useOperationFeedback':{useOperationFeedback:()=>feedback},'../../../framework/data/api/apiFailure':{failureMessage:e=>e.message},'../../../framework/data/api/crudSaveFailure':{getCrudSaveFailure:(e,message)=>({ok:false,message,errors:e.errors})},'../../../framework/runtime/applicationUi':{useWorkspaceCommands:()=>({navigateWithinWorkspace:async(...a)=>navigation.push(a),recordCreated:id=>created.push(id)})},'../ids':{[constant+'_IDS']:{[lower]:1,[lower+'List']:2,[lower+'Detail']:3}},['../config/'+lower+'.schema']:{[constant+'_FORM_FIELDS']:bindable.map(field=>({field}))},['../model/'+entity+'Model']:{['empty'+entity]:()=>({enabled:false})},['../data/'+lower+'.queries']:{['useGet'+entity+'Query']:(...a)=>(queryArgs=a,{data:old}),['useAdd'+entity+'Mutation']:()=>[request=>({unwrap:async()=>{creates.push(request);return accepted;}})],['useSave'+entity+'Mutation']:()=>[request=>({unwrap:async()=>{saves.push(request);if(updateError)throw Object.assign(new Error('Conflict'),{errors:{name:'stale'}});return accepted;}})]}};
 const exports={};vm.runInNewContext(transpile.outputText,{exports,require:k=>{assert(Object.hasOwn(modules,k),k);return modules[k];}});
 const binding=exports[lower+'Binding']; assert.equal(binding.getRecordId(old),5);assert.deepEqual(json(binding.sections.map(s=>[s.id,s.fields.map(f=>f.field)])),[['main',['name','readOnlyCode']],['extra',['enabled','quantity','city']]]);
 assert.equal(binding.getFields(old).readOnlyCode,'LOCK');assert.equal(binding.getFields(old).hiddenValue,undefined);
 assert.equal(binding.withFields(old,{...accepted,readOnlyCode:'bad'}).readOnlyCode,'LOCK');assert.equal(binding.withFields(old,accepted).hiddenValue,'secret');
 assert.deepEqual(json(exports['project'+entity+'Create']({enabled:false,quantity:0,city:null,readOnlyCode:'bad',hiddenValue:'bad'})),{enabled:false,quantity:0,city:null});
 assert.deepEqual(json(exports['project'+entity+'Patch'](old,{...old,enabled:false,quantity:0,city:null,readOnlyCode:'bad'})),{enabled:false,quantity:0,city:null});
 assert.deepEqual(json(exports['project'+entity+'Patch'](old,old)),{});
 const edit=exports['use'+entity+'EditSession'](old);let result=await edit.commit.persist(accepted,{expectedVersion:'captured-V1'});assert.equal(result.ok,true);assert.deepEqual(json(saves[0]),{id:5,changes:{name:'New',enabled:false,quantity:0,city:null,...(versioned?{rowVersion:'captured-V1'}:{})}});
 if(versioned){assert.equal(result.revision,'accepted-V3');assert.equal((await edit.commit.persist(accepted,{})).ok,false);assert.equal(saves.length,1);}
 assert.equal((await edit.commit.persist(old,{expectedVersion:'captured-V1'})).ok,false);assert.equal(saves.length,1);
 updateError=true;result=await edit.commit.persist(accepted,{expectedVersion:'captured-V1'});assert.equal(result.ok,false);assert.equal(result.errors.name,'stale');
 const create=exports['use'+entity+'CreateSession']();assert.equal(create.page.scopeKey,'scope-a');assert.deepEqual(json(options.initial),{enabled:false});assert.equal(pending.k,'scope-a');assert.equal(pending.p.isDirty(),true);assert.equal(pending.p.discard(),true);
 assert.equal((await options.commit.create({enabled:false,quantity:0,city:null})).ok,true);assert.deepEqual(json(creates),[{enabled:false,quantity:0,city:null}]);assert.deepEqual(created,['5']);await actions.find(a=>a.id==='save').onClick();await new Promise(r=>setImmediate(r));assert.deepEqual(navigation[0],[1,3,'5']);
 for(const id of [null,'0','-1','1.5','2147483648','bad','5']){page={...page,recordId:id};exports['use'+entity+'DetailPage']();assert.equal(queryArgs[1].skip,id!=='5');}
 console.log(`PASS ${entity} ${versioned?'versioned':'non-versioned'}: manual-token template executed with mocked binding, create/edit, sparse null/false/zero, skip, failure, action routing`);
}
console.log('PASS R09 static source checks and four mock adapter variants. Native C#/Scriban, real framework session and browser remain unexecuted.');
})().catch(e=>{console.error(e);process.exitCode=1;});
