"""Fresh compact Grid editor checks using real React components with a mock catalog.
Build the existing offline harness first: node scripts/rsg-offline-browser-build.cjs.
No SQL Server or native generation claims are made by this test.
"""
import os
from pathlib import Path
import tempfile
from playwright.sync_api import sync_playwright

out = Path(os.environ.get('GUD_BROWSER_TMP', str(Path(tempfile.gettempdir()) / 'sg_browser')))
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM', '/usr/bin/chromium'), headless=True, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1300, 'height': 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content('<!doctype html><html><head></head><body><div id="root"></div></body></html>')
    page.add_style_tag(path=str(out / 'app.css'))
    page.evaluate('''() => {
        const storage = new Map();
        Object.defineProperty(window, 'localStorage', {value: {getItem: k => storage.get(k) ?? null,
            setItem: (k,v) => storage.set(k,String(v)), removeItem: k => storage.delete(k)}});
        window.fetch = async () => ({ok:true,json:async()=>[]});
    }''')
    page.add_script_tag(path=str(out / 'bundle.js'))
    page.wait_for_timeout(250)
    page.evaluate('''() => {
        const { newGridSettings } = load('src/model/designerGridSettings');
        const GridSettingsEditor = load('src/components/inspector/editors/GridSettingsEditor').default;
        const table = window.testTables.tables.find(t => t.id === 8320);
        table.columns.find(c => c.id === 83206).metadata.dataType = 'nvarchar';
        table.columns.find(c => c.id === 83206).metadata.valueKind = 'string';
        const fixture = newGridSettings(table);
        Object.assign(fixture.columns.find(c => c.ColumnID === 83204), {
            ColumnHeader: 'Custom phone display', ColumnWidth: 190, MinWidth: 75,
            Align: 'right', HeaderAlignment: 'center', IsLink: true, Searchable: false,
            DisplayType: 'text', RendererKey: 'phone-renderer', Pinned: 'left', ValueKind: 'string',
            FormatJson: '{"locale":"en-IN","futureKey":true}',
            OptionsJson: '[{"value":1,"label":"Custom","futureKey":true}]'
        });
        window.initialGrid = structuredClone(fixture);
        const entry = { Grid: {GridID:1005,TableID:8320,RowIdColumnId:83201,OpenTabId:null,SchemaVersion:7},
            Columns: fixture.columns.map(c => ({...c,GridID:1005})),
            Sources: fixture.sources.map(s => ({...s,GridID:1005,SourceID:501})) };
        window.catalogEntry = entry;
        window.fetch = async (url) => ({ok:true,json:async()=>url.endsWith('/1005') ? entry : url.endsWith('/grids') ? [entry.Grid] : []});
        document.getElementById('root').style.display = 'none';
        const node = document.createElement('div'); node.id='compact-test'; node.style.width='380px'; document.body.appendChild(node);
        const root = DOM.createRoot(node);
        function Harness() {
            const [value,setValue] = React.useState(fixture);
            window.gridState = value;
            return React.createElement(GridSettingsEditor,{value,tables:window.testTables,onChange:setValue});
        }
        root.render(React.createElement(Harness));
        window.roundTripGrid = () => {
            const f = load('src/model/factory');
            const {serializeDesignerDocument} = load('src/model/designerDocumentSerializer');
            const {deserializeDesignerDocument} = load('src/model/designerDocumentDeserializer');
            const doc = f.createDoc(window.testTables);
            const p = f.initializeTabControl(f.makePage('CompactGridTest'),window.testTables,8370);
            const section = f.makeSection({name:'Phone grid'},1,'List');
            section.gridSettings = structuredClone(window.gridState);
            p.tabs[0].children[1].sections = [section]; doc.pages.push(p);
            const payload = serializeDesignerDocument(doc);
            const grid = payload.AppGrids.find(g => g.TableID === 8320);
            const rows = payload.AppGridColumns.filter(c => c.GridID === grid.GridID);
            const idKeys = new Set(['PageID','TabID','SectionID','LayoutID','ParentLayoutID','GridID','OpenTabId','SourceID','ParentSourceId','ChildTabId']);
            const saved = JSON.parse(JSON.stringify(payload),(k,v)=>idKeys.has(k)&&typeof v==='number'&&v<0?200000-v:v);
            saved.Revisions=Object.fromEntries(saved.AppPages.map(x=>[x.PageID,'compact-test']));
            const reopened=deserializeDesignerDocument(saved,window.testTables);
            const again=serializeDesignerDocument(reopened);
            const savedGrid=saved.AppGrids.find(g=>g.TableID===8320);
            return {rows, reopened:again.AppGridColumns.filter(c=>c.GridID===savedGrid.GridID),
                savedSources:again.AppGridSources.filter(s=>s.GridID===savedGrid.GridID)};
        };
    }''')
    editor = page.locator('#compact-test')
    column = editor.get_by_label('Grid column', exact=True)
    column.select_option('83204')
    for label in ['Grid column header','Grid format locale','Grid fraction digits','Add registered relationship']:
        assert editor.get_by_label(label, exact=True).count() == 0, label
    for text in ['Column formatting','Grid display options','Registered sources','Minimum width','Cell alignment','Header alignment','Display type','Renderer','Value type','Pinned','Searchable','Link']:
        assert editor.get_by_text(text, exact=True).count() == 0, text
    initial = page.evaluate('window.initialGrid')
    editor.get_by_role('button', name='Up', exact=True).click()
    editor.get_by_text('Hidden', exact=True).click()
    current = page.evaluate('window.gridState')
    assert current['sources'] == initial['sources']
    before = next(c for c in initial['columns'] if c['ColumnID']==83204)
    after = next(c for c in current['columns'] if c['ColumnID']==83204)
    assert after == {**before, 'ColumnOrder':before['ColumnOrder']-1,'IsHidden':True}
    column.select_option('83201')
    assert editor.get_by_role('button',name='Remove',exact=True).is_disabled()
    column.select_option('83206')
    editor.get_by_role('button',name='Remove',exact=True).click()
    editor.get_by_label('Add grid column').select_option('83206')
    new = next(c for c in page.evaluate('window.gridState')['columns'] if c['ColumnID']==83206)
    assert new['ColumnHeader']=='Remarks' and new['DisplayType']=='nvarchar' and new['ValueKind']=='string'
    assert new['ColumnWidth'] is None and new['FormatJson'] is None and new['OptionsJson'] is None and new['Searchable'] is True
    result = page.evaluate('window.roundTripGrid()')
    assert [{k:v for k,v in c.items() if k!='GridID'} for c in result['rows']] == [{k:v for k,v in c.items() if k!='GridID'} for c in result['reopened']]
    assert len(result['savedSources']) == 1
    editor.get_by_label('Registered grid').select_option('1005')
    page.wait_for_timeout(150)
    column.select_option('83204')
    assert editor.get_by_role('button',name='Remove',exact=True).count()==0
    assert editor.get_by_text('Hidden',exact=True).count()==0
    assert editor.get_by_label('Add grid column').count()==0
    current=page.evaluate('window.gridState'); registered=page.evaluate('window.catalogEntry')
    assert current['referenceOnly'] is True and current['columns']==registered['Columns'] and current['sources']==registered['Sources']
    assert not errors,errors
    print('PASS: compact UI, retained all custom overrides after hide/reorder, PK protection, remove/re-add metadata defaults, mock save/reopen payload, registered catalog immutability; 0 browser errors.')
    browser.close()
