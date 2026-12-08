"""Actual React Designer in Chromium, isolated mock API, never a live SQL test."""
from pathlib import Path
import os, json, tempfile
from playwright.sync_api import sync_playwright
out = Path(os.environ.get('GUD_BROWSER_TMP', str(Path(tempfile.gettempdir()) / 'sg_browser')))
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
    page.add_style_tag(content='body::after{content:"SECTION GRID · ACTUAL DESIGNER · MOCK API / NO SQL";position:fixed;bottom:8px;right:10px;z-index:99999;background:#fff;border:1px solid #b6c3d0;border-radius:4px;padding:5px 8px;font:11px Arial;color:#38495b;pointer-events:none}')
    page.evaluate('''() => {const map=new Map(); Object.defineProperty(window,'localStorage',{value:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k),clear:()=>map.clear()}});
      window.saved=null; window.calls=[];
      window.fetch=async (url,options)=>{const p=url.replace('/api','');window.calls.push([options.method,p]); let res=[];
       if(p==='/designer/final-save') {const data=JSON.parse(options.body);window.submitted=data;const keys=new Set(['PageID','TabID','SectionID','LayoutID','ParentLayoutID','GridID','OpenTabId','SourceID','ParentSourceId','ChildTabId','AddEditDesignPageID']);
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
        click('New design'); page.locator('#new-page-name').fill('Employee'); shot('01_New_Employee_Design'); click('Create'); click('Page')
        page.locator('.p-section').filter(has_text='Page Properties').locator('select').first.select_option('8370'); shot('02_Employee_Table_Binding')
        page.get_by_role('tab',name='UI Structure').click(); click('TabControl'); page.wait_for_timeout(300)
        print('TABS',page.locator('body').inner_text()[:4000],flush=True)
        # Actual initialized Details child, not synthetic form UI.
        page.get_by_text('Detail',exact=True).first.click(); shot('03_Employee_Details')
        page.get_by_role('tab',name='UI Structure').click(); click('SectionList'); shot('04_Section_Grid_Added')
        inspector=page.locator('.inspector'); inspector.locator('input.text-input').first.fill('Phone Numbers')
        page.get_by_role('tab',name='Grid',exact=True).click(); page.get_by_label('Grid source table').select_option('8320'); shot('05_Phone_Grid_Source')
        # Hide owner from grid display. Primary key remains hidden and retained.
        page.get_by_role('button',name='Employee ID',exact=True).first.click(); inspector.get_by_text('Hidden',exact=True).click(); shot('06_Grid_Columns')
        inspector.get_by_text('Bind to parent record',exact=True).click(); page.get_by_label('Related field').select_option('83202'); shot('07_Owner_Relationship')
        page.get_by_label('New Add/Edit design name').fill('PhoneAddEdit'); shot('08_Create_AddEdit_Design'); click('Create Add/Edit Design'); shot('09_Popup_Canvas')
        page.get_by_role('tab',name='UI Structure').click(); click('SectionDetail'); page.get_by_role('tab',name='DbColumn').click()
        for field in ['Phone Type','Phone Number','Dial','Remarks']: page.get_by_role('button',name=f'Add {field} to selected section').click()
        shot('10_Phone_Popup_Controls'); click('Return to parent section'); shot('11_Parent_Layout_Restored')
        page.get_by_role('tab',name='Grid',exact=True).click(); shot('12_Popup_Linked_To_Grid'); click('Final Save'); page.wait_for_timeout(900)
        saved=page.evaluate('window.saved'); assert saved, page.locator('body').inner_text()[-2000:]
        binding=next(r['Settings']['RelatedGrid'] for r in saved['AppLayoutProperties'] if 'RelatedGrid' in r['Settings']); popup=next(r for r in saved['AppPages'] if r['PageName']=='PhoneAddEdit')
        print('BINDING',binding,'POPUP',popup,flush=True); assert binding['AddEditDesignPageID']==popup['PageID'] and binding['ParentColumnID']==83701 and binding['RelatedColumnID']==83202
        assert {83203,83204,83205,83206} <= {r['ColumnID'] for r in saved['AppLayoutMappings'] if r['LayoutType']=='Control'}
        (evidence/'Mock_Final_Save_Payload.json').write_text(json.dumps(page.evaluate('window.submitted'),indent=2))
        (evidence/'Mock_Saved_Response.json').write_text(json.dumps(saved,indent=2))
        page.get_by_role('tab',name='Designs').click(); shot('13_Final_Save_And_Design_Catalog'); page.evaluate('window.restartDesigner()'); page.wait_for_timeout(900)
        assert page.get_by_text('Phone Numbers',exact=True).count()>0
        shot('14_Reopened_Employee'); page.locator('.section-node').filter(has_text='Phone Numbers').first.click(); page.get_by_role('tab',name='Grid',exact=True).click(); page.get_by_label('Add/Edit Design',exact=True).scroll_into_view_if_needed(); shot('15_Reopened_Grid_Binding'); assert not errors,errors
        print('PASS full browser mock Designer flow',errors,flush=True)
    except Exception as exc:
        print('FAIL',exc,errors,page.locator('body').inner_text()[:6000],flush=True);shot('DEBUG_failure');raise
    finally: browser.close()
