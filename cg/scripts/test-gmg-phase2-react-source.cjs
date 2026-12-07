// Source and mock substitution checks only. Native tests use the actual C# Scriban renderer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const root = 'Server/Templates/SmartOffice/';
const read = p => fs.readFileSync(p, 'utf8');
const manifest = JSON.parse(read(root+'manifest.json'));
const kinds = ['Ids','ListHook','DetailHook','Api','Provider','Queries','Service','Route','Module'];
const catalog = read('Server/Compatibility/Generation/Contracts/ReviewedArtifactCatalog.cs');
const preview = read('Server/Compatibility/Generation/Services/ProjectGenerationService.cs');
const contextSource = read('Server/Compatibility/Templating/ReviewedModuleContext.cs');
const pageContext = read('Server/Compatibility/Templating/TemplateContextFactory.cs');
assert(preview.includes('DependencyGraph.ValidateCuratedFiles(preflight'));
assert(preview.includes('STANDARD_RENDERERS_PENDING'));
for (const kind of kinds) {
  const entry = manifest.artifacts.find(x=>x.templateKey==='standard.react.'+kind);
  assert(entry, kind); assert.equal(entry.template, 'React/Modules/Shared/'+kind+'.sbn');
  assert(catalog.includes('Entry("'+kind+'"'));
  assert(fs.existsSync(root+entry.template));
}
for (const part of ['context.expectedVersion','rowVersion: revision','revision: saved.rowVersion','Object.is(record.{c.FieldName}, next.{c.FieldName})','values.{c.FieldName} === undefined']) assert(contextSource.includes(part),part);
assert(pageContext.includes('recordVersion: record.rowVersion'));
const base = root+'Skeleton/HRMS-Dec01/files/client/packages/my-bs-controls/src/page-framework/entity/';
assert(read(base+'useBsEntityDetails.ts').includes('?.recordVersion'));
assert(read(base+'useBsEntityFormSession.ts').includes('expectedVersion: original.revision'));
(async()=>{
for (const [name,key] of [['Designation','id'], ['Grade','gradeKey']]) {
 for (const versioned of [true,false]) {
  const lower=name.toLowerCase(), fields=['name','effectiveDate','enabled','quantity'];
  const context={module_name:name,create_session_type:`Partial<${name}FormValues>`,module_lower:lower,module_key:lower,ids_export:name.toUpperCase()+'_IDS',fields_export:name.toUpperCase()+'_FORM_FIELDS',record_key:key,section_binding:`[{id:'general',fields:${name.toUpperCase()}_FORM_FIELDS.filter(field=>['name'].includes(field.field))},{id:'extra',fields:${name.toUpperCase()}_FORM_FIELDS.filter(field=>['effectiveDate','enabled','quantity'].includes(field.field))}]`,header_value:'query.data?.name',create_projection:'{ '+fields.map(f=>`...(values.${f} === undefined ? {} : { ${f}: values.${f} })`).join(', ')+' }',patch_projection:fields.map(f=>`...(Object.is(record.${f}, next.${f}) ? {} : { ${f}: next.${f} })`).join(', '),row_version_suffix:versioned?', rowVersion: revision':'',edit_context_parameter:versioned?', context: { expectedVersion?: string }':'',edit_revision_guard:versioned?"        const revision = context.expectedVersion;\n        if (!revision) throw new Error('Missing edit revision; reload the record before saving.');\n":'',edit_revision_result:versioned?', revision: saved.rowVersion':'',field_projection:fields.map(f=>`    ${f}: record.${f},`).join('\n'),detail_model_import:`{ empty${name}, type ${name}Entity, type ${name}FormValues }`,fields_adapter_import:'',field_adapter_binding:'',back_to_list:`onClick: () => void navigateWithinWorkspace(${name.toUpperCase()}_IDS.${lower}, ${name.toUpperCase()}_IDS.${lower}List),`};
  const code=read(root+'React/Modules/Shared/DetailHook.sbn').replace(/\{\{ model\.imports\.(i\d+) \}\}/g,(_,k)=>'./'+k).replace(/\{\{ model\.([a-z_]+) \}\}/g,(_,k)=>{assert(Object.hasOwn(context,k),k);return context[k];});
  assert.equal(ts.createSourceFile('hook.ts',code,ts.ScriptTarget.Latest,true).parseDiagnostics.length,0);
  assert(code.includes('record.'+key)); assert(code.includes('saved.'+key));
  assert(code.includes("id:'general'"));assert(code.includes("id:'extra'"));
  if(key!=='id') assert(!code.includes('record.id'));
  const payloads=[], exports={};
  const saved={ [key]: 5, name:'unchanged', effectiveDate:null, enabled:false, quantity:0, ...(versioned?{rowVersion:'updated-revision'}:{}) };
  const modules={react:{useState:v=>[v,()=>{}]}, './i0':{failureMessage:e=>e.message}, './i1':{getCrudSaveFailure:(e,message)=>({ok:false,message})}, './i2':{}, './i3':{}, './i4':{[context.fields_export]:fields.map(field=>({field}))}, './i5':{}, './i6':{['useSave'+name+'Mutation']:()=>[request=>{payloads.push(request);return {unwrap:async()=>saved};}]},'my-bs-controls':{}};
  const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(js,{exports,require:k=>{assert(Object.hasOwn(modules,k),k);return modules[k];}});
  const record={ [key]:5, name:'unchanged', effectiveDate:'2026-01-01',enabled:true,quantity:5,...(versioned?{rowVersion:'latest-query-revision'}:{}) };
  const session=exports['use'+name+'EditSession'](record);
  const result=await session.commit.persist({...record,effectiveDate:null,enabled:false,quantity:0},{expectedVersion:'original-edit-token'});
  assert.equal(result.ok,true);
  assert.deepEqual(JSON.parse(JSON.stringify(payloads)),[{id:5,changes:{effectiveDate:null,enabled:false,quantity:0,...(versioned?{rowVersion:'original-edit-token'}:{})}}]);
  if(versioned) {
    assert.equal(result.revision,'updated-revision');
    const failed=await session.commit.persist({...record,quantity:0},{});
    assert.equal(failed.ok,false);assert.equal(payloads.length,1,'Missing token must not issue request');
  }
  console.log(`PASS: ${name}, ${versioned?'versioned':'nonversioned'} mock persistence, sparse null/false/zero, unchanged omission, ${versioned?'edit token and refresh':'no invented token'}`);
 }
}
console.log('PASS: nine shared template aliases, existing planner guard, four mock DetailHook substitutions and TypeScript syntax. Native Scriban execution not tested.');
})().catch(e=>{console.error(e);process.exitCode=1;});
