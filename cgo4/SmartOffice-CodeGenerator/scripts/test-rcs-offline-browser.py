"""Controlled actual React inspector test. Fixture grid/entity API, no SQL writes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, json
root=Path(os.environ.get('GUD_BROWSER_TMP','/tmp/rcs-browser'))
out=Path(os.environ.get('RCS_BROWSER_EVIDENCE',str(root/'evidence')));out.mkdir(parents=True,exist_ok=True)
profile=json.loads(Path('src/catalogs/related-section-contracts.json').read_text())[0]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=b.new_page(viewport={'width':1100,'height':900});page.set_default_timeout(5000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content('<html><body><div id="root"></div></body></html>');page.add_style_tag(path=str(root/'app.css'));page.add_script_tag(path=str(root/'bundle.js'))
 page.evaluate('''(profile)=>{
 const h=React.createElement,load=loadCG; const {createDoc,makePage,makeSection,initializeTabControl}=load('src/model/factory');const {locate,updateNode}=load('src/model/tree');const {createRelatedBundle}=load('src/model/relatedDesignDraft'); const {newGridSettings}=load('src/model/designerGridSettings');const Setup=load('src/components/inspector/editors/RelatedSectionSetup').default;
 const table=(id,name,fields,standard)=>({id,name,key:name.toLowerCase(),metadata:{tableId:id,primaryKeyColumnId:fields[0][0],isStandardGridSource:standard},columns:fields.map(([cid,name,sql='int'],i)=>({id:cid,name,key:String(cid),label:name,type:sql==='int'?'integer':'text',metadata:{tableId:id,columnId:cid,fieldName:name,controlType:'TXT',sqlDataType:sql,sqlIsNullable:i!==1,sqlIsIdentity:i===0,includedInForm:i>0}}))});
 const parent=table(8370,'Employee',[[83701,'EmployeeId'],[83702,'Name','nvarchar']],true);const child=table(8330,'Addresses',profile.columns.map(c=>[c.id,c.wire,c.sqlType]),false); const tables={tables:[parent,child]},base=createDoc(tables),pages=[];
 const grid={...newGridSettings(child),gridId:1006,executionMode:'Specialized',executionRouteKey:'OwnerAddresses',rowIdColumnId:83301,referenceOnly:true};grid.sources[0]={...grid.sources[0],SourceID:1006,GridID:1006};grid.columns.forEach(c=>c.GridID=1006);
 const host={...initializeTabControl(makePage('Employee1'),tables,8370),primaryTableId:8370};const detail=host.tabs[0].children[1];const section={...makeSection({name:'Addresses'},1,'List'),row:detail.sections[0].rowSpan,gridSettings:grid};detail.sections.push(section);base.pages=[host];
 const apiService=load('src/api/designerApi').designerApi;apiService.grid=async()=>({Grid:{GridID:1006,TableID:8330,RowIdColumnId:83301,OpenTabId:null,SchemaVersion:1,ExecutionMode:'Specialized',ExecutionRouteKey:'OwnerAddresses'},Columns:grid.columns,Sources:grid.sources});apiService.entityTypes=async()=>[{EntityTypeCode:'EMP',EntityTypeName:'Employee',EntityTypeId:102}];
 function App(){const [doc,setDoc]=React.useState(base);window.fixtureDoc=doc;const api={doc,relatedCatalog:{pages,loading:false,error:'',refresh:()=>{}},update:(key,patch)=>setDoc(d=>updateNode(d,key,patch)),createRelatedBundle:req=>{try{setDoc(createRelatedBundle(doc,pages,req));return true;}catch(e){window.failure=e.message;return false;}},openRelatedDesign:()=>{}};return h('div',{className:'app',style:{width:'500px',overflow:'auto',padding:'12px'}},h(Setup,{entry:locate(doc,section.id),api,tab:'Setup',onFields:()=>{},onAdvanced:()=>{}}));}
 DOM.createRoot(document.getElementById('root')).render(h(App));
 }''',profile)
 page.get_by_label('Registered owner type').wait_for(); page.wait_for_function("document.querySelector('[aria-label=\"Registered owner type\"]').value==='EMP'")
 button=page.get_by_role('button',name='Register & link reusable SectionList');assert button.is_disabled();page.get_by_text('Confirm relationship and register existing contract').click();assert button.is_enabled();page.screenshot(path=str(out/'registration-ready.png'));button.click();page.get_by_role('button',name='Open shared SectionList').wait_for();assert page.evaluate('fixtureDoc.pages.length')==4;assert not errors,errors;print('PASS: actual React specialized setup with registered grid + active EMP fixture; confirmation required; atomic registration and linked state. No SQL writes.'); b.close()
