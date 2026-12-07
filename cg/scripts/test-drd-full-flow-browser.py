"""Actual Designer App/React, browser storage and controlled API; not native SQL/generation/Apply."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(os.environ['GUD_BROWSER_TMP']); out=Path(os.environ.get('DRD_BROWSER_EVIDENCE',str(root/'flow-evidence')));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);p=b.new_page(viewport={'width':1440,'height':960});p.set_default_timeout(7000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_content('<html><body><div id="root"></div></body></html>');p.add_style_tag(path=str(root/'app.css'));p.add_script_tag(path=str(root/'bundle.js'))
 p.evaluate('''()=>{
 const load=loadCG;const {createDoc,makePage,initializeTabControl}=load('src/model/factory');
 const table=(id,name,fields)=>({id,name,key:name.toLowerCase(),metadata:{tableId:id,primaryKeyColumnId:fields[0][0],isStandardGridSource:true},columns:fields.map(([cid,name,sql='int'],i)=>({id:cid,name,key:String(cid),label:name,type:sql==='int'?'integer':'text',metadata:{tableId:id,columnId:cid,fieldName:name,controlType:'TXT',sqlDataType:sql,sqlIsNullable:i!==1,sqlIsIdentity:i===0,includedInForm:i>0}}))});
 const tables={tables:[table(1,'Employee',[[11,'EmployeeId'],[12,'Name','nvarchar']]),table(2,'Qualification',[[21,'QualificationId'],[22,'EmployeeId'],[23,'Title','nvarchar'],[24,'Remarks','nvarchar']])]};
 const base=createDoc(tables);base.pages=[{...initializeTabControl(makePage('Employee'),tables,1),primaryTableId:1}];
 const docKey='smartoffice-code-generator-doc-v1';window.storage=new Map([['mini-ui-autosave','on'],[docKey,JSON.stringify(base)]]);
 Object.defineProperty(window,'localStorage',{value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}});
 window.calls=[];window.posts=[];window.previews=[];window.mode='conflict';window.saved=null;
 const active={workspaceId:'browser-test',revision:1,name:'Fixture target',rootPath:'C:/controlled-fixture',mode:'Existing',targetContract:'SmartOffice-BaseProject-v1',metadataScope:'fixture',overrides:{modules:{},artifacts:{}}};
 const identityKeys=new Set(['PageID','TabID','SectionID','LayoutID','ParentLayoutID','GridID','OpenTabId','SourceID','ParentSourceId','ChildTabId','ComponentDesignPageID','OwningModulePageID','AddEditDesignPageID']);
 const remap=(k,v)=>identityKeys.has(k)&&typeof v==='number'&&v<0?200000-v:v;
 const catalog=()=>saved?saved.AppPages.map(page=>{const r=saved.AppLayoutMappings.find(l=>l.PageID===page.PageID&&l.ParentLayoutID===null);const s=saved.AppLayoutProperties.find(x=>x.LayoutID===r.LayoutID)?.Settings??{};return {...page,LayoutType:r.LayoutType,DesignPurpose:s.DesignPurpose,ComponentName:s.ComponentName,OwningModulePageID:s.OwningModulePageID,AddEditDesignPageID:s.AddEditDesignPageID,Nodes:[]}}):[];
 window.fetch=async(url,options)=>{const path=url.replace('/api','');calls.push([options.method,path]);const reply=(status,data)=>({ok:status===200,status,json:async()=>data});
 if(path==='/workspaces/local-setup')return reply(200,{activeWorkspace:active,registered:[],generatorLocation:'fixture'});
 if(path==='/designer/final-save'){const body=JSON.parse(options.body);posts.push(body);if(mode==='conflict')return reply(409,{message:'Stale revision fixture'});if(mode==='retry'&&posts.length===2)return reply(503,{message:'Lost response fixture'});saved=JSON.parse(JSON.stringify(body),remap);saved.Revisions=Object.fromEntries(saved.AppPages.map(x=>[x.PageID,'fixture-revision']));return reply(200,saved);}
 if(path==='/designer/pages'||path==='/designer/designs')return reply(200,catalog());
 if(path.startsWith('/designer/pages/')&&saved)return reply(200,saved);
 if(path==='/generation/fresh-models/preview'){const body=JSON.parse(options.body);previews.push(body);const file=(id,path,required)=>({changeId:id,artifactId:id,relativePath:path,status:'New',contentKind:'Text',operation:'Write',currentHash:null,generatedHash:'fixture',currentContent:null,generatedContent:'// fixture only',mergedContent:null,baselineContent:null,requiredChangeIds:required});const changes=[file('host','client/Employee.tsx',['child']),file('child','client/QualificationSection.tsx',[])];return reply(200,{...body,targetRoot:active.rootPath,metadataRevision:'fixture',files:changes.map(c=>({...c,templateId:c.changeId==='host'?'R04':'SG01',originalContent:null,originalHash:null})),reviewNotes:[],registrations:[],canApply:true,approval:{previewId:'fixture-preview',workspaceId:active.workspaceId,workspaceRevision:active.revision,fingerprint:'fixture',planFingerprint:'fixture-plan',expiresUtc:'2099-01-01',changes,diagnostics:[]}});}
 return reply(200,[]);};
 window.restartDesigner=()=>{if(window.testRoot)window.testRoot.unmount();window.testRoot=DOM.createRoot(document.getElementById('root'));window.testRoot.render(React.createElement(load('src/workspace/NavigationGuard').NavigationGuardProvider,null,React.createElement(load('src/workspace/WorkspaceSession').WorkspaceSessionProvider,null,React.createElement(load('src/App').default,{tables,workspaceId:active.workspaceId}))));};restartDesigner();
 }''')
 try:
  p.locator('.child-chip').filter(has_text='Detail').click();p.get_by_role('treeitem',name='Registered Tables',exact=True).locator('.tree-view-chevron').click();table=p.get_by_role('treeitem',name='Qualification',exact=True);table.wait_for()
  # Actual browser DataTransfer through Designer drop zone, not a direct model call.
  table.drag_to(p.locator('.tab-content'),target_position={'x':8,'y':8});p.get_by_label('Related table').wait_for();assert p.get_by_label('Related table').input_value()=='2'
  p.get_by_label('Confirm relationship').check();p.get_by_role('button',name='Select fields →').click();p.get_by_label('Remarks form').uncheck();p.get_by_role('button',name='Create related design').click();p.get_by_role('button',name='Open shared SectionList').wait_for();assert p.evaluate('posts.length')==0
  p.evaluate('window.dispatchEvent(new Event("pagehide"))');before=p.evaluate('JSON.parse(storage.get("smartoffice-code-generator-doc-v1:recovery"))');assert len(before['pages'])==4
  p.locator('.topbar').click(position={'x':10,'y':10});p.keyboard.press('Control+z');p.wait_for_function('document.querySelector(".canvas-page-select")!==null');p.evaluate('window.dispatchEvent(new Event("pagehide"))');assert p.evaluate('JSON.parse(storage.get("smartoffice-code-generator-doc-v1:recovery")).pages.length')==1
  p.keyboard.press('Control+Shift+z');p.evaluate('window.dispatchEvent(new Event("pagehide"))');after=p.evaluate('JSON.parse(storage.get("smartoffice-code-generator-doc-v1:recovery"))');assert after['pages']==before['pages']
  print('PASS actual App: table drop, related bundle creation, single Undo/Redo, no HTTP write before Final Save',flush=True)
  p.evaluate('restartDesigner()');p.locator('.child-chip').filter(has_text='Detail').click();p.locator('.section-node').filter(has_text='Qualification').wait_for();assert p.evaluate('posts.length')==0
  p.get_by_role('button',name='Final Save',exact=True).first.click();p.wait_for_function('posts.length===1');p.wait_for_function('!storage.has("smartoffice-designer-save-attempt:default")');assert p.evaluate('JSON.parse(storage.get("smartoffice-code-generator-doc-v1:recovery")).pages.length')==4
  p.evaluate("mode='retry'");p.get_by_role('button',name='Final Save',exact=True).first.click();p.wait_for_function('posts.length===3');p.wait_for_function('!storage.has("smartoffice-designer-save-attempt:default")');assert p.evaluate('JSON.stringify(posts[1])===JSON.stringify(posts[2])');assert p.evaluate('saved.AppPages.length')==4
  assert p.evaluate('(()=>{const bindings=saved.AppLayoutProperties.filter(p=>p.Settings.RelatedGrid);const link=bindings[0].Settings.RelatedGrid;return bindings.length===1&&link.ComponentDesignPageID>0&&link.AddEditDesignPageID>0&&saved.AppPages.some(p=>p.PageID===link.ComponentDesignPageID)&&saved.AppPages.some(p=>p.PageID===link.AddEditDesignPageID)})()')
  print('PASS actual App: recovered draft, mock 409 retains draft, identical 503 retry, committed ID readback',flush=True)
  p.locator('.child-chip').filter(has_text='Detail').click();p.locator('.section-node').filter(has_text='Qualification').locator('.section-head').click();p.get_by_role('button',name='Generate host + related').click();p.get_by_role('button',name='Generate / Refresh').wait_for();host=p.evaluate('saved.AppPages.find(p=>p.PageName==="Employee").PageID');assert p.locator('#fresh-page').input_value()==str(host)
  p.get_by_role('button',name='Generate / Refresh').click();p.wait_for_function('previews.length===1');assert p.evaluate('previews[0].pageId')==host;p.get_by_text('Preview ready',exact=True).wait_for();assert p.get_by_role('button',name='Apply Selected (0)').is_disabled()
  p.get_by_label('Include in Apply').check();assert p.get_by_role('button',name='Apply Selected (1)').is_disabled();p.get_by_text('Selection ▾',exact=True).click();p.get_by_role('button',name='Select coherent module changes').click();assert p.get_by_role('button',name='Apply Selected (2)').is_enabled();assert not p.evaluate('calls.some(x=>x[1].endsWith("/apply"))')
  p.screenshot(path=str(out/'host_related_review.png'));assert not errors,errors;print('PASS actual App: committed host selection, preview HTTP identity, incomplete dependency blocks Apply, coherent selection enables review; no Apply sent',flush=True)
 except Exception:
  print('FAIL body:',p.locator('body').inner_text()[:5000], 'errors:',errors,flush=True);p.screenshot(path=str(out/'debug.png'));raise
 finally:b.close()
