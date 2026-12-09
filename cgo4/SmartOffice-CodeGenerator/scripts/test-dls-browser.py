"""Actual React/Chromium, archived Department layout and controlled metadata/HTTP, not live SQL."""
from pathlib import Path
import json, os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
bundle=Path(os.environ['GUD_BROWSER_TMP']); out=Path(os.environ.get('DLS_BROWSER_EVIDENCE',str(bundle/'dls-evidence')));out.mkdir(parents=True,exist_ok=True)
committed=json.loads((root.parent/'TESTING_BACKUP/department-deliverable/original-committed-A.json').read_text())
columns=json.loads((root/'tests/fixtures/form-schema/department.columns.json').read_text())
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);p=b.new_page(viewport={'width':1440,'height':900});p.set_default_timeout(6500);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_content('<html><body><div id="root"></div></body></html>');p.add_style_tag(path=str(bundle/'app.css'));p.add_script_tag(path=str(bundle/'bundle.js'))
 p.evaluate('''({committed,columns})=>{
 const load=loadCG, h=React.createElement;
 const table={tableId:8380,tableName:'Department',primaryKeyColumnId:83801,tableLabel:'Departments',softDeleteColumnName:null,isStandardGridSource:true};
 const {emptyColumn}=load('src/metadata/columnOptions');
 const liveCols=columns.map(c=>({...emptyColumn(8380),...Object.fromEntries(Object.entries(c).map(([k,v])=>[k[0].toLowerCase()+k.slice(1),v]))}));
 window.originalColumns=liveCols;window.liveCatalog={tables:[table],columns:liveCols,choiceGroups:[]};
 window.savedFixture=committed;
 window.storage=new Map([['mini-ui-autosave','on']]);
 Object.defineProperty(window,'localStorage',{value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}});
 window.draftKey='smartoffice-cg-draft-v1:default:columns:8380';window.docKey='smartoffice-code-generator-doc-v1:workspace:dls-test';window.posts=[];window.puts=[];window.readFail=false;window.race=false;
 window.fetch=async(url,opts)=>{const path=url.replace('/api','');const reply=(status,data)=>({ok:status===200,status,json:async()=>data});
 if(path==='/designer/pages'||path==='/designer/designs')return reply(200,[{...committed.AppPages[0],RootLayoutID:900004,LayoutType:'Page',DesignPurpose:'Main',Nodes:[]}]);
 if(path==='/designer/pages/1100')return reply(200,savedFixture);
 if(path==='/appTables')return readFail?reply(503,{message:'Controlled metadata readback failure'}):reply(200,liveCatalog.tables);
 if(path==='/appColumns'){if(race)storage.set(draftKey,JSON.stringify({original:originalColumns,value:originalColumns.map(c=>({...c,columnHeader:'New external draft'}))}));return reply(200,liveCatalog.columns);}
 if(path==='/metadata/choice-groups')return reply(200,[]);
 if(path==='/appTables/8380/columns'&&opts.method==='PUT'){const changes=JSON.parse(opts.body);puts.push(changes);const saved=changes.map(c=>c.value);liveCatalog={...liveCatalog,columns:liveCatalog.columns.map(c=>saved.find(s=>s.columnId===c.columnId)||c)};return reply(200,saved);}
 if(path==='/designer/final-save'){const body=JSON.parse(opts.body);posts.push(body);savedFixture={...body,Revisions:{'1100':'fixture-committed'}};return reply(200,savedFixture);}
 if(path==='/workspaces/local-setup')return reply(200,{activeWorkspace:{workspaceId:'dls-test',revision:1,name:'DLS',rootPath:'C:/dls',mode:'GenerationOnly'},registered:[],generatorLocation:'fixture'});
 return reply(200,[]);};
 const {getDesignerSchema}=load('src/services/metadataService');
 function Host(){const [catalog,setCatalog]=React.useState(liveCatalog);return h(load('src/App').default,{tables:getDesignerSchema(catalog),workspaceId:'dls-test',metadataCatalog:catalog,onMetadataCatalogChange:setCatalog});}
 window.restart=()=>{if(window.testRoot)window.testRoot.unmount();window.testRoot=DOM.createRoot(document.getElementById('root'));window.testRoot.render(h(load('src/workspace/NavigationGuard').NavigationGuardProvider,null,h(load('src/workspace/WorkspaceSession').WorkspaceSessionProvider,null,h(Host))));};
 restart();
 }''',{'committed':committed,'columns':columns})
 def final():p.get_by_role('button',name='Final Save',exact=True).first.click()
 def open_saved():
  p.get_by_role('button',name='Open Saved Page',exact=True).click();p.locator('#saved-page').select_option(label='Department');p.get_by_role('button',name='Open',exact=True).click();p.locator('.mdw-tab-label').filter(has_text='Department').wait_for()
 def dialog():return p.get_by_role('dialog',name='Pending Global Metadata')
 def checkpoint():return p.evaluate('JSON.parse(storage.get(docKey+":recovery")||storage.get(docKey))')
 def clean():
  assert 'local edits' not in p.locator('.topbar').inner_text().lower(),p.locator('.topbar').inner_text()
  assert not p.evaluate('loadCG("src/model/designerPendingState").hasPendingDesignerChanges(JSON.parse(storage.get(docKey+":recovery")||storage.get(docKey)))')
 try:
  open_saved();p.locator('.tab-chip.is-hidden').wait_for();assert p.locator('.child-chip').count()==2;clean()
  before=checkpoint();p.get_by_title('Hide hidden tabs again').click();p.get_by_text('All tabs are hidden.',exact=False).last.wait_for();p.get_by_title('Show hidden tabs').click();p.locator('.child-chip').filter(has_text='Detail').click();p.locator('.child-chip').filter(has_text='List').click();clean();assert before==checkpoint();assert checkpoint()['pages'][0]['tabs'][0]['visible'] is False
  p.screenshot(path=str(out/'hidden-parent-visible.png'));print('PASS archived hidden parent is visible by default; view toggles and child selection keep payload clean and IsVisible false',flush=True)
  # Reordered keys and row order alone must not create a blocker or dirty flag.
  p.evaluate('''()=>{const reverse=v=>Array.isArray(v)?v.map(reverse):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).reverse().map(([k,x])=>[k,reverse(x)])):v;storage.set(docKey+':recovery',JSON.stringify(reverse(JSON.parse(storage.get(docKey)))));storage.set(draftKey,JSON.stringify({original:originalColumns,value:originalColumns.slice().reverse().map(reverse)}));restart();}''')
  p.locator('.tab-chip.is-hidden').wait_for();clean();assert p.evaluate('!loadCG("src/services/relatedMetadataGuard").pendingRelatedMetadata(JSON.parse(storage.get(docKey)))');print('PASS reordered JSON recovery and column rows are not false edits',flush=True)
  p.evaluate('storage.set(draftKey,JSON.stringify({original:originalColumns,value:originalColumns.map(c=>c.columnId===83802?{...c,columnHeader:"Edited globally"}:c)}))');final();dialog().wait_for();p.screenshot(path=str(out/'pending-global-dialog.png'));assert p.evaluate('posts.length===0');raw=p.evaluate('storage.get(draftKey)');dialog().get_by_role('button',name='Cancel',exact=True).click();assert p.evaluate('storage.get(draftKey)')==raw
  final();p.evaluate('readFail=true');dialog().get_by_role('button',name='Review Metadata').click();dialog().get_by_role('alert').filter(has_text='Controlled metadata readback failure').wait_for();assert p.evaluate('storage.get(draftKey)')==raw;p.evaluate('readFail=false');dialog().get_by_role('button',name='Cancel').click()
  final();p.evaluate('race=true');p.once('dialog',lambda d:d.accept());dialog().get_by_role('button',name='Discard Draft').click();dialog().get_by_role('alert').filter(has_text='changed during review').wait_for();assert p.evaluate('storage.get(draftKey)')!=raw;p.evaluate('race=false');dialog().get_by_role('button',name='Cancel').click()
  p.evaluate('storage.set(draftKey,"{bad")');final();assert not dialog().get_by_role('button',name='Review Metadata').is_enabled();assert p.evaluate('storage.get(draftKey)==="{bad"');p.once('dialog',lambda d:d.accept());dialog().get_by_role('button',name='Discard Draft').click();dialog().wait_for(state='detached');assert p.evaluate('!storage.has(draftKey)');assert p.evaluate('puts.length===0&&posts.length===0');print('PASS cancel, failed readback, concurrent change, malformed draft and explicit scoped discard',flush=True)
  p.evaluate('''()=>{const v=originalColumns.map(c=>c.columnId===83802?{...c,columnHeader:'Already saved'}:c);liveCatalog={...liveCatalog,columns:v};storage.set(draftKey,JSON.stringify({original:originalColumns,value:v}));}''');final();dialog().get_by_role('button',name='Review Metadata').click();dialog().wait_for(state='detached');assert p.evaluate('!storage.has(draftKey)&&puts.length===0&&posts.length===0');clean();print('PASS exact fresh committed readback clears stale draft without SQL write',flush=True)
  # Live editor uses existing API, without automatically committing the Designer.
  p.evaluate('''()=>{const v=liveCatalog.columns.map(c=>c.columnId===83802?{...c,columnHeader:'Review saved'}:c);storage.set(draftKey,JSON.stringify({original:liveCatalog.columns,value:v}));}''');final();dialog().get_by_role('button',name='Review Metadata').click();editor=p.get_by_role('dialog',name='Global column metadata — Department');editor.wait_for();p.once('dialog',lambda d:d.accept());editor.get_by_role('button',name='Save Column Metadata').click();editor.get_by_text('Saved.',exact=True).wait_for();assert p.evaluate('puts.length===1&&posts.length===0&&!storage.has(draftKey)');editor.get_by_role('button',name='Back to Designer').click();editor.wait_for(state='detached');clean();final();p.wait_for_function('posts.length===1');p.get_by_text('No pending changes',exact=True).wait_for();assert p.evaluate('posts[0].AppTabs.Tabs[0].IsVisible===false');assert not errors,errors;print('PASS review/save global metadata, retry Final Save separately, hidden SQL flag preserved',flush=True)
 except Exception:
  print('FAIL',p.locator('body').inner_text()[:4500],errors,flush=True);p.screenshot(path=str(out/'failure.png'));raise
 finally:b.close()
