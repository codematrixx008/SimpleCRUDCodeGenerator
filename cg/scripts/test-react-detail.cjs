// Offline substitution and mock execution only; --native additionally checks real Scriban output.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const compiler = process.env.TSC_PATH || require.resolve('typescript/bin/tsc');
const ts = require(path.join(path.dirname(compiler), '../lib/typescript.js'));
const read = p => fs.readFileSync(p, 'utf8');
const json = p => JSON.parse(read(p));
const archive = path.join('baseline', fs.readdirSync('baseline').find(x => x.endsWith('.zip')));
const original = p => execFileSync('unzip', ['-p', archive, 'BTS_Office_Employee/' + p], { encoding: 'utf8' }).replace(/\r\n/g, '\n').trimEnd() + '\n';
const contracts = json('Server/Templates/SmartOffice/react-list-targets.json');
const models = json('Server/Templates/SmartOffice/typescript-model-targets.json');
const template = read('Server/Templates/SmartOffice/React/Pages/detail-page.tsx.sbn');
function render(c, snapshot, request) {
  const d = snapshot.Document;
  const api = models.find(m => m.tableId === c.tableId);
  assert.equal(d.SchemaVersion, 3);
  assert.equal(d.Revisions[request.pageId], request.expectedRevision);
  const page = d.AppPages.find(p => p.PageID === request.pageId);
  assert.equal(page.PageID, c.pageId); assert.equal(page.PageKey, c.moduleKey); assert.equal(page.PrimaryTableID, c.tableId);
  const root = d.AppLayoutMappings.find(l => l.PageID === page.PageID && l.LayoutType === 'Page' && l.ParentLayoutID === null);
  const tab = d.AppTabs.ChildTabs.find(t => t.TabID === request.childTabId && t.TabType === 'Detail');
  assert.equal(tab.TabID, c.detailTabId); assert.equal(tab.GridID, null);
  const child = d.AppLayoutMappings.find(l => l.TabID === tab.TabID && l.LayoutType === 'Tab');
  const parent = d.AppLayoutMappings.find(l => l.LayoutID === child.ParentLayoutID && l.ParentLayoutID === root.LayoutID);
  assert(d.AppTabs.Tabs.some(t => t.TabID === parent.TabID));
  const parentTable = d.AppLayoutProperties.find(p => p.LayoutID === parent.LayoutID)?.Settings.TableID;
  assert(parentTable == null || parentTable === c.tableId);
  const columns = snapshot.Columns.filter(v => v.TableId === c.tableId);
  assert.equal(columns.length, api.formFields.length + api.entityFields.length);
  for (const field of [...api.formFields,...api.entityFields]) {
    const column = columns.find(v => v.ColumnId === field.columnId);
    assert.equal(column.ColumnName, field.physicalName); assert.equal(column.DataType.toLowerCase(), field.dataType);
    assert(!column.FieldName || column.FieldName === field.fieldName);
  }
  const lower = c.moduleName[0].toLowerCase() + c.moduleName.slice(1);
  const placements = d.AppLayoutMappings.filter(l => l.ParentLayoutID === child.LayoutID);
  assert.equal(placements.length, 1); assert.equal(placements[0].LayoutType, 'Section');
  const section = d.AppSections.find(s => s.SectionID === placements[0].SectionID);
  assert.equal(section.SectionName, lower + '-detail'); assert.equal(section.SectionType,'Form'); assert.equal(section.IsVisible,true); assert.equal(section.GridID,null);
  const controls = d.AppLayoutMappings.filter(l => l.ParentLayoutID === placements[0].LayoutID);
  assert(controls.every(l => l.LayoutType === 'Control'));
  assert.deepEqual(controls.map(l => l.ColumnID).sort(),api.formFields.map(f => f.columnId).sort());
  const n=c.moduleName;
  const imports = ["import { BsFormProvider, BsModuleDetailPage, useBsMessages } from 'my-bs-controls';", `import { ${n}DetailForm } from '../form/${n}DetailForm';`, `import {\n  ${lower}Binding,\n  use${n}Actions,\n  use${n}CreateSession,\n  use${n}DetailPage,\n  use${n}EditSession,\n} from '../hooks/use${n}DetailPage';`, `import type { ${n}Entity, ${n}FormValues } from '../model/${n}Model';`].join('\n');
  const values = {record_key:'id',field_adapter_prop:'',imports,module_name:c.moduleName,binding_name:lower+'Binding',binding_expression:'{'+lower+'Binding}',section_name:lower+'-detail',source_binding:"{{ kind: 'supplied', value: record }}"};
  return template.replace(/\{\{ model\.([a-z_]+) \}\}/g, (_,key)=>{assert(Object.hasOwn(values,key),key);return values[key];}).trimEnd()+'\n';
}
assert.equal(contracts.length,2);
for (const c of contracts) {
  const snapshot = json(`tests/fixtures/react-list/${c.moduleKey}.json`);
  const request = {pageId:c.pageId,childTabId:c.detailTabId,expectedRevision:snapshot.Document.Revisions[c.pageId]};
  const name = c.moduleName, lower = name[0].toLowerCase()+name.slice(1);
  const rel = `client/src/modules/${c.moduleKey}/pages/${name}Detail.tsx`;
  const hook = original(`client/src/modules/${c.moduleKey}/hooks/use${name}DetailPage.ts`);
  assert(hook.includes(`idPrefix: '${lower}-detail'`));
  assert(hook.includes(`export const ${lower}Binding:`));
  for (const suffix of ['Actions','CreateSession','DetailPage','EditSession']) assert(hook.includes(`export function use${name}${suffix}(`));
  const baseline = original(rel), code = render(c,snapshot,request);
  assert.equal(code,baseline,`${name} exact source parity`);
  const parsed=ts.createSourceFile(rel,code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  assert.equal(parsed.parseDiagnostics.length,0);
  const changed=structuredClone(snapshot);
  changed.Document.AppLayoutMappings.reverse(); changed.Document.AppLayoutMappings.filter(l=>l.LayoutType==='Control').forEach(l=>{l.PositionIndex=100-l.PositionIndex;l.RowNo=10;l.ColSpan=2;});
  changed.Document.AppGrids=[];changed.Document.AppGridSources=[];changed.Document.AppGridColumns=[];
  assert.equal(render(c,changed,request),code,'Detail wrapper independent of geometry and runtime grid');
  assert.throws(()=>render(c,snapshot,{...request,expectedRevision:'stale'}));
  assert.throws(()=>render(c,snapshot,{...request,childTabId:c.listTabId}));
  const removed=structuredClone(snapshot); removed.Document.AppLayoutMappings.splice(removed.Document.AppLayoutMappings.findIndex(l=>l.LayoutType==='Control'),1); assert.throws(()=>render(c,removed,request));
  const renamed=structuredClone(snapshot); renamed.Document.AppSections[0].SectionName='changed';assert.throws(()=>render(c,renamed,request));
  // Instrument the original dependency contracts; no actual React mount or API execution.
  const calls=[], binding={}, commit={}, validation={}, page={}, record={id:42}, save=async()=>true;
  let detail={creating:true};
  const provider=()=>{}, wrapper=()=>{}, formComponent=()=>{}, fragment=Symbol('fragment');
  const session={form:{validation},page:{scopeKey:'create:42'},message:'Created message'};
  const editSession={commit,message:'Edit message',setMessage:m=>calls.push(['message',m])};
  const deps={
    'my-bs-controls':{BsFormProvider:provider,BsModuleDetailPage:wrapper,useBsMessages:()=>((_,fallback)=>fallback)},
    [`../form/${name}DetailForm`]:{[`${name}DetailForm`]:formComponent},
    [`../hooks/use${name}DetailPage`]:{[`${lower}Binding`]:binding,[`use${name}DetailPage`]:()=>detail,[`use${name}CreateSession`]:()=>session,[`use${name}EditSession`]:r=>{calls.push(['edit',r]);return editSession;},[`use${name}Actions`]:(...args)=>calls.push(['actions',...args])},
    'react/jsx-runtime':{jsx:(type,props,key)=>({type,props,key}),jsxs:(type,props,key)=>({type,props,key}),Fragment:fragment}
  };
  const transpiled=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020},reportDiagnostics:true});
  assert.equal(transpiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  const module={exports:{}};new Function('require','module','exports',transpiled.outputText)(key=>{assert(Object.hasOwn(deps,key),key);return deps[key];},module,module.exports);
  const component=module.exports.default;
  const createNode=component(); assert.equal(createNode.type.name,`Create${name}`);
  const create=createNode.type(); assert.equal(create.type,wrapper);
  const createProvider=create.props.children[0]; assert.equal(createProvider.type,provider);assert.equal(createProvider.props.form,validation); assert.equal(createProvider.props.idPrefix,lower+'-detail');assert.equal(createProvider.props.recordKey,'create:42');assert.equal(createProvider.props.children.type,formComponent);assert.equal(create.props.children[1].props.children,'Created message');
  detail={creating:false,isLoading:true}; assert.equal(component().props.role,'status'); assert.equal(component().props.children,'Loading…');
  for(const failure of [{valid:false,data:record},{valid:true,isError:true,data:record},{valid:true,data:null}]){detail=failure;assert.equal(component().props.role,'alert');}
  detail={valid:true,data:record};const editNode=component();assert.equal(editNode.type.name,`Edit${name}`);assert.equal(editNode.key,42);
  const edit=editNode.type(editNode.props);assert.equal(edit.type,wrapper);assert.deepEqual(edit.props.source,{kind:'supplied',value:record});assert.equal(edit.props.binding,binding);assert.equal(edit.props.commit,commit);edit.props.invalid();
  const body=edit.props.render({form:{save,isDirty:true,isSaving:false}});assert.equal(body.type,fragment);assert.equal(body.props.children[0].type,formComponent);const action=body.props.children[1];assert.equal(action.type(action.props),null);assert.equal(body.props.children[2].props.children,'Edit message');assert.deepEqual(calls,[['edit',record],['message','Correct the highlighted fields.'],['actions',save,true,false]]);
  const dest=`generated/reference-pair/${c.moduleKey}/${name}Detail.tsx`;
  if(process.argv.includes('--native'))assert.equal(read(`generated/native-react-detail/${c.moduleKey}/${name}Detail.tsx`).replace(/\r\n/g,'\n').trimEnd()+'\n',baseline); else { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest,code); }
  console.log(`PASS ${name}: exact original text, TSX syntax, create/edit/loading/error/action delegation (mock), layout/grid independence, incompatible binding rejection`);
}
for(const [file,needle] of [['Server/Compatibility/Generation/Resolvers/ReactDetailResolver.cs','DETAIL_BINDING_MISMATCH'],['Server/Compatibility/Generation/Resolvers/ReactDetailResolver.cs','DETAIL_REGISTRATION_MISMATCH'],['Server/Compatibility/Generation/Services/ProjectGenerationService.cs','repository.LoadProjectAsync'],['Server/Compatibility/Generation/Renderers/ReactDetailRenderer.cs','engine.Render("react.detail-page"'],['Server/CodeGeneration/Api/GenerationController.cs','react-detail/preview'],['Server/Program.cs','AddScoped<ReactDetailGenerationService>'],['src/App.tsx','generateProject: openProjectGeneration'],['Server/CodeGeneration/Engine/TemplateCatalog.cs','new("R07", "React/DetailPage.sbn"'],['src/api/generationApi.ts','react-detail/preview'],['Server/Compatibility/Templating/TemplateContextFactory.cs','binding_expression']])assert(read(file).includes(needle));
console.log('PASS static integration guards (9)');
