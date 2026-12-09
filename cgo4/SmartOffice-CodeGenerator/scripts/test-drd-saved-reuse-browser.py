"""Actual React Quick Setup in Chromium; synthetic metadata and in-memory draft, no SQL writes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(os.environ.get('GUD_BROWSER_TMP','/tmp/cds-browser'))
out=Path(os.environ.get('DRD_BROWSER_EVIDENCE',str(root/'drd-evidence')));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);page=b.new_page(viewport={'width':1400,'height':900});page.set_default_timeout(5000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content('<html><body><div id="root"></div></body></html>');page.add_style_tag(path=str(root/'app.css'));page.add_script_tag(path=str(root/'bundle.js'))
 page.evaluate('''()=>{
  const h=React.createElement,load=loadCG;
  const {createDoc,makePage,makeSection,initializeTabControl}=load('src/model/factory');
  const {locate,updateNode}=load('src/model/tree');
  const {createRelatedBundle}=load('src/model/relatedDesignDraft');
  const Setup=load('src/components/inspector/editors/RelatedSectionSetup').default;
  const table=(id,name,fields)=>({id,name,key:name.toLowerCase(),metadata:{tableId:id,primaryKeyColumnId:fields[0][0],isStandardGridSource:true},columns:fields.map(([cid,name,sql='int'],i)=>({id:cid,name,key:String(cid),label:name,type:sql==='int'?'integer':'text',metadata:{tableId:id,columnId:cid,fieldName:name,controlType:'TXT',sqlDataType:sql,sqlIsNullable:i!==1,sqlIsIdentity:i===0,includedInForm:i>0}}))});
  const parent=table(1,'Employee',[[11,'EmployeeId'],[12,'Name','nvarchar']]);
  const child=table(2,'Qualification',[[21,'QualificationId'],[22,'EmployeeId'],[23,'Title','nvarchar'],[24,'Remarks','nvarchar']]);
  const tables={tables:[parent,child]},base=createDoc(tables),catalogPages=[];
  const host=name=>{const p={...initializeTabControl(makePage(name),tables,1),primaryTableId:1};const d=p.tabs[0].children[1];d.sections.push({...makeSection({name:'Qualifications'},1,'List'),row:d.sections[0].rowSpan});return p;};
  base.pages=[host('Employee'),host('EmployeeOther')];const ids=base.pages.map(p=>p.tabs[0].children[1].sections[1].id);window.initial=base;
  const {serializeDesignerDocument:serialize}=load('src/model/designerDocumentSerializer');
  const savedDraft=createRelatedBundle(base,[],{sectionId:ids[0],tableId:2,binding:{...load('src/model/sectionGridBinding').defaultSectionGridBinding(),ParentColumnID:11,RelatedColumnID:22},gridFields:[23],formFields:[23],owner:'new',form:'new'});
  const remap=(v,k='')=>Array.isArray(v)?v.map(x=>remap(x)):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([key,value])=>[key,remap(value,key)])):/^(PageID|TabID|SectionID|LayoutID|ParentLayoutID|GridID|OpenTabId|SourceID|ParentSourceId|ChildTabId|ComponentDesignPageID|OwningModulePageID|AddEditDesignPageID)$/.test(k)&&typeof v==='number'&&v<0?200000-v:v;
  const saved=remap(JSON.parse(JSON.stringify(serialize(savedDraft))));
  for(const pg of saved.AppPages.filter(p=>p.PrimaryTableID===2)){const r=saved.AppLayoutMappings.find(l=>l.PageID===pg.PageID&&l.ParentLayoutID===null);const props=saved.AppLayoutProperties.find(l=>l.LayoutID===r.LayoutID)?.Settings;catalogPages.push({...pg,LayoutType:r.LayoutType,...props});}
  window.pending=[];const apiModule=load('src/api/designerApi').designerApi;apiModule.load=id=>new Promise((resolve,reject)=>pending.push({id,resolve:()=>resolve(saved),reject:()=>reject(Error('Simulated load failure'))}));
  function App(){const [doc,setDoc]=React.useState(base),[index,setIndex]=React.useState(0),[tab,setTab]=React.useState('Setup');window.fixtureDoc=doc;const id=ids[index];
   const api={doc,relatedCatalog:{pages:catalogPages,loading:false,error:'',refresh:()=>{}},update:(key,patch)=>setDoc(d=>updateNode(d,key,patch)),createRelatedBundle:req=>{try{const next=createRelatedBundle(doc,catalogPages,req);setDoc(next);return true;}catch(e){window.failure=e.message;return false;}},openRelatedDesign:()=>{},generateHostRelated:()=>{}};
   return h('div',{className:'app',style:{width:'430px',maxHeight:'100vh',overflow:'auto',padding:'12px'}},h('button',{onClick:()=>{setIndex(1);setTab('Setup')}},'Second host'),h(Setup,{key:id+':'+(locate(doc,id).section.gridSettings?.tableId??''),entry:locate(doc,id),api,tab,onFields:()=>setTab('Fields'),onAdvanced:()=>setTab('Advanced')}));}
  DOM.createRoot(document.getElementById('root')).render(h(App));
 }''')
 page.get_by_label('Related table').select_option('2');page.wait_for_function('pending.length===1');assert page.get_by_label('Confirm relationship').is_disabled()
 page.get_by_label('Reusable SectionList').select_option('new');page.evaluate('pending[0].resolve()');page.wait_for_timeout(100);assert page.get_by_role('button',name='Create related design').is_disabled()
 page.get_by_label('Reusable SectionList').select_option(index=1);page.wait_for_function('pending.length>=2');page.evaluate('pending[pending.length-1].reject()');page.get_by_text('Simulated load failure').wait_for();assert page.get_by_role('button',name='Link reusable component').is_disabled()
 page.get_by_role('button',name='Retry configuration').click();page.wait_for_function('pending.length>=3');page.evaluate('pending[pending.length-1].resolve()');page.get_by_text('Reuse QualificationSection',exact=False).wait_for();page.wait_for_function('pending.length>=4');page.get_by_label('Confirm relationship').check();page.get_by_role('button',name='Select fields →').click();assert page.get_by_role('button',name='Link reusable component').is_disabled();page.evaluate('pending[pending.length-1].resolve()');page.get_by_label('Title form').wait_for();assert page.get_by_label('Title form').is_checked();page.get_by_role('button',name='Link reusable component').click();page.get_by_role('button',name='Open shared SectionList').wait_for();assert page.evaluate('fixtureDoc.pages.length')==2;assert page.evaluate('fixtureDoc.pages[0].tabs[0].children[1].sections[1].relatedGrid.ComponentDesignPageID>0');assert not errors,errors
 print('PASS saved component async: stale response ignored, failed read retry, canonical form readiness gate, committed component linked without new roots.');b.close()
