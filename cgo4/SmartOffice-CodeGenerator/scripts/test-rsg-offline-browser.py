"""Actual React Designer in Chromium, isolated mock API, never a live SQL test."""
from pathlib import Path
import os, json, tempfile
from playwright.sync_api import sync_playwright
out = Path(os.environ.get('GUD_BROWSER_TMP', str(Path(tempfile.gettempdir()) / 'rsg_browser')))
evidence = Path(os.environ.get('SG_EVIDENCE', str(out / 'evidence')))
evidence.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM','/usr/bin/chromium'), headless=True, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1600, 'height': 1100})
    page.set_default_timeout(4000)
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_content('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div></body></html>')
    page.add_style_tag(path=str(out/'app.css'))
    page.add_style_tag(content='body::after{content:"RELATED SECTION · ACTUAL DESIGNER · MOCK API / NO SQL";position:fixed;bottom:8px;right:10px;z-index:99999;background:#fff;border:1px solid #b6c3d0;border-radius:4px;padding:5px 8px;font:11px Arial;color:#38495b;pointer-events:none}')
    page.evaluate('''() => {const map=new Map(); Object.defineProperty(window,'localStorage',{value:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),clear:()=>map.clear()}});
      window.saved=null; window.calls=[];
      window.fetch=async (url,options)=>{const p=url.replace('/api','');window.calls.push([options.method,p]); let res=[];
       if(p==='/designer/grids'||p.startsWith('/designer/grids/')) {
         const entries=[{GridID:1005,TableID:8320,RowIdColumnId:83201,OpenTabId:null,SchemaVersion:1},{GridID:1006,TableID:8330,RowIdColumnId:83301,OpenTabId:null,SchemaVersion:1}];
         if(p==='/designer/grids')res=entries;else {const grid=entries.find(g=>g.GridID===Number(p.split('/').pop())); const table=window.testTables.tables.find(t=>t.id===grid.TableID);res={Grid:grid,Columns:table.columns.map((c,i)=>({GridID:grid.GridID,ColumnID:c.id,ColumnHeader:c.label,ColumnOrder:i,IsHidden:i===0||i===1||(grid.GridID===1006&&i===2),IsLink:false,DisplayType:c.type,RendererKey:null,ColumnWidth:null,MinWidth:null,Align:null,HeaderAlignment:null,Searchable:true,OptionsJson:null,Pinned:null,ValueKind:null,FormatJson:null})),Sources:[{SourceID:grid.GridID,GridID:grid.GridID,TableID:grid.TableID,ParentSourceId:null,RelationId:null}]};}}
       else if(p==='/generation/design-component/preview') {window.generationRequest=JSON.parse(options.body);return {ok:false,status:503,json:async()=>({message:'Native .NET generation is not available in this isolated browser test.'})};}
       else if(p==='/designer/final-save') {const data=JSON.parse(options.body);window.submitted=data;const keys=new Set(['PageID','TabID','SectionID','LayoutID','ParentLayoutID','GridID','OpenTabId','SourceID','ParentSourceId','ChildTabId','AddEditDesignPageID']);
       window.saved=JSON.parse(JSON.stringify(data),(key,value)=>keys.has(key)&&typeof value==='number'&&value<0?(key==='GridID'?1100-value:200000-value):value);window.saved.Revisions=Object.fromEntries(window.saved.AppPages.map(x=>[x.PageID,'sg-mock-revision']));res=window.saved;}
       else if(window.saved&&(p==='/designer/designs'||p==='/designer/pages'))res=window.saved.AppPages.map(x=>{const root=window.saved.AppLayoutMappings.find(r=>r.PageID===x.PageID);return {...x,RootLayoutID:root.LayoutID,LayoutType:root.LayoutType,DesignPurpose:window.saved.AppLayoutProperties.find(r=>r.LayoutID===root.LayoutID).Settings.DesignPurpose};});
       else if(window.saved&&p.startsWith('/designer/pages/')) {const id=Number(p.split('/').pop()),d=window.saved;const rows=d.AppLayoutMappings.filter(r=>r.PageID===id);for(let i=0;i<rows.length;i++)rows.push(...d.AppLayoutMappings.filter(r=>r.ParentLayoutID===rows[i].LayoutID));const ids=new Set(rows.map(r=>r.LayoutID)),tabs=new Set(rows.map(r=>r.TabID)),sections=new Set(rows.map(r=>r.SectionID));const ss=d.AppSections.filter(r=>sections.has(r.SectionID));const pt=d.AppTabs.Tabs.filter(r=>tabs.has(r.TabID)),ct=d.AppTabs.ChildTabs.filter(r=>tabs.has(r.TabID));const gs=new Set([...ss,...ct].map(r=>r.GridID));res={...d,AppPages:d.AppPages.filter(r=>r.PageID===id),Revisions:{[id]:d.Revisions[id]},AppLayoutMappings:rows,AppLayoutProperties:d.AppLayoutProperties.filter(r=>ids.has(r.LayoutID)),AppSections:ss,AppTabs:{Tabs:pt,ChildTabs:ct},AppGrids:d.AppGrids.filter(r=>gs.has(r.GridID)),AppGridColumns:d.AppGridColumns.filter(r=>gs.has(r.GridID)),AppGridSources:d.AppGridSources.filter(r=>gs.has(r.GridID)),ToolbarActions:d.ToolbarActions.filter(r=>tabs.has(r.ChildTabId))};}
       return {ok:true,json:async()=>res};};}''')
    page.add_script_tag(path=str(out/'bundle.js'))
    page.wait_for_timeout(600)
    def shot(name):
        page.wait_for_timeout(180); page.screenshot(path=str(evidence/(name+'.png')))
        print('CAPTURE',name,flush=True)
    def click(name): page.get_by_role('button',name=name,exact=True).first.click()
    try:
        click('New design'); page.locator('#new-page-name').fill('Employee'); click('Create'); click('Page')
        page.locator('.p-section').filter(has_text='Page Properties').locator('select').first.select_option('8370')
        page.get_by_role('tab',name='UI Structure').click(); click('TabControl'); page.wait_for_timeout(300)
        page.get_by_text('Detail',exact=True).first.click(); shot('01_Employee_Detail')
        page.get_by_role('tab',name='UI Structure').click(); click('SectionList')
        inspector=page.locator('.inspector'); inspector.locator('input.text-input').first.fill('Phone Numbers')
        page.get_by_role('tab',name='Grid',exact=True).click(); page.get_by_label('Registered grid').select_option('1005'); page.wait_for_timeout(300); shot('02_Registered_Phone_Grid')
        inspector.get_by_text('Bind to parent record',exact=True).click(); page.get_by_label('Related field').select_option('83202')
        for i, mode in enumerate(['popup','inline','inline-outside']):
            page.get_by_label('Open Mode').select_option(mode); shot(f'0{3+i}_Phone_Mode_{mode}')
        page.get_by_label('Open Mode').select_option('popup')
        page.get_by_label('New Add/Edit design name').fill('PhoneAddEdit'); click('Create Add/Edit Design')
        page.get_by_role('tab',name='UI Structure').click(); click('SectionDetail'); page.get_by_role('tab',name='DbColumn').click()
        for field in ['Phone Type','Phone Number','Dial','Remarks']: page.get_by_role('button',name=f'Add {field} to selected section').click()
        shot('06_Phone_Editor_Design'); click('Return to parent section'); page.get_by_role('tab',name='Grid',exact=True).click(); shot('07_Phone_Registration')
        page.get_by_role('tab',name='UI Structure').click(); click('SectionList'); page.get_by_role('tab',name='Settings',exact=True).click(); inspector.locator('input.text-input').first.fill('Postal Addresses')
        page.get_by_role('tab',name='Grid',exact=True).click(); page.get_by_label('Registered grid').select_option('1006'); page.wait_for_timeout(300); shot('08_Registered_Address_Grid')
        inspector.get_by_text('Bind to parent record',exact=True).click(); assert page.get_by_label('Owner type').input_value()=='EMP'; assert page.get_by_label('Related field').input_value()=='83302'; shot('09_Address_Owner_Binding')
        for i, mode in enumerate(['popup','inline','inline-outside']):
            page.get_by_label('Open Mode').select_option(mode); shot(f'{10+i:02d}_Address_Mode_{mode}')
        page.get_by_label('New Add/Edit design name').fill('AddressAddEdit'); click('Create Add/Edit Design')
        page.get_by_role('tab',name='UI Structure').click(); click('SectionDetail'); page.get_by_role('tab',name='DbColumn').click()
        for field in ['Address Type','Complete Address','Map']: page.get_by_role('button',name=f'Add {field} to selected section').click()
        shot('13_Address_Editor_Design'); click('Return to parent section'); page.get_by_role('tab',name='Grid',exact=True).click(); shot('14_Address_Registration')
        click('Final Save'); page.wait_for_timeout(900)
        saved=page.evaluate('window.saved'); assert saved, page.locator('body').inner_text()[-2000:]
        bindings={r['Settings']['RelatedGrid']['RelatedColumnID']:r['Settings']['RelatedGrid'] for r in saved['AppLayoutProperties'] if 'RelatedGrid' in r['Settings']}
        assert bindings[83202]['EditorMode']=='popup' and bindings[83302]['EditorMode']=='inline-outside'
        assert bindings[83302]['OwnerTypeBinding']=={'RelatedColumnID':83402,'EntityTypeCode':'EMP'}
        assert {1005,1006}<={r['GridID'] for r in saved['AppGrids']}
        for owner,name in [(83202,'PhoneAddEdit'),(83302,'AddressAddEdit')]:
            assert bindings[owner]['AddEditDesignPageID']==next(r['PageID'] for r in saved['AppPages'] if r['PageName']==name)
        assert {83203,83204,83205,83206,83303,83304,83305} <= {r['ColumnID'] for r in saved['AppLayoutMappings'] if r['LayoutType']=='Control'}
        (evidence/'Mock_Final_Save_Payload.json').write_text(json.dumps(page.evaluate('window.submitted'),indent=2))
        (evidence/'Mock_Saved_Response.json').write_text(json.dumps(saved,indent=2))
        page.get_by_role('tab',name='Designs').click(); shot('15_Saved_Design_Catalog'); page.evaluate('window.restartDesigner()'); page.wait_for_timeout(900)
        for i, (section, mode) in enumerate([('Phone Numbers','popup'),('Postal Addresses','inline-outside')]):
            page.locator('.section-node').filter(has_text=section).first.click(); page.get_by_role('tab',name='Grid',exact=True).click()
            assert page.get_by_label('Open Mode').input_value()==mode; page.get_by_label('Open Mode').scroll_into_view_if_needed(); shot(f'{16+i:02d}_Reopened_{section.replace(" ","_")}')
        click('Generate Related Section'); page.wait_for_timeout(400)
        request=page.evaluate('window.generationRequest'); assert request and request['relatedSection'] is True and request['expectedRevision']=='sg-mock-revision'
        (evidence/'Mock_Generation_Request.json').write_text(json.dumps(request,indent=2)); shot('18_Generation_Request_Native_Backend_Unavailable')
        assert not errors,errors
        print('PASS phone + address binding, three opening mode selections, mock save/reopen and generation request',errors,flush=True)
    except Exception as exc:
        print('FAIL',exc,errors,page.locator('body').inner_text()[:6000],flush=True);shot('DEBUG_failure');raise
    finally: browser.close()
