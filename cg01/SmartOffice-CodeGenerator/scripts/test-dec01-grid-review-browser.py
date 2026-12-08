"""Real React/Chromium with a mocked grid preview endpoint. No native API or SQL execution."""
import json
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
harness = Path(os.environ.get('GUD_BROWSER_TMP', str(Path(tempfile.gettempdir()) / 'sg_browser')))
evidence = root / 'docs/v2/evidence/p05'
fixture = json.loads((root / 'tests/fixtures/dec01-department/department.grid.reference.json').read_text())
artifact = dict(artifactType='GridSchema', relativePath='review/departments/grid-1011.schema.json',
                content=json.dumps(fixture, indent=2), fieldCount=6, originalContent=None,
                diagnostics=[dict(code='GRID_REVIEW_ONLY', severity='info', message='Committed grid metadata review only. No SQL writes or workspace Apply.')])
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM', '/usr/bin/chromium'), headless=True, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content('<!doctype html><html><head></head><body><div id="root"></div></body></html>')
    page.add_style_tag(path=str(harness / 'app.css'))
    page.evaluate('''() => {
        const storage = new Map();
        Object.defineProperty(window, 'localStorage', {value: {getItem: k => storage.get(k) ?? null,
            setItem: (k,v) => storage.set(k,String(v)), removeItem: k => storage.delete(k)}});
        window.fetch = async () => ({ok:true,json:async()=>[]});
    }''')
    page.add_script_tag(path=str(harness / 'bundle.js'))
    page.wait_for_timeout(200)
    page.evaluate('''artifact => {
        window.gridRequests = [];
        window.fetch = async (url, config) => {
            if (url.endsWith('/generation/grid-schema/preview')) {
                window.gridRequests.push(JSON.parse(config.body));
                return {ok:true,json:async()=>artifact};
            }
            return {ok:true,json:async()=>[]};
        };
        document.getElementById('root').style.display='none';
        const node=document.createElement('div');document.body.appendChild(node);
        DOM.createRoot(node).render(React.createElement(load('src/components/dialogs/FormSchemaDialog').default, {
            selection:{pageId:1100,tabId:1101,revision:'mock-committed-revision',artifact:'GridSchema'},onClose:()=>{}
        }));
    }''', artifact)
    dialog = page.get_by_role('dialog', name='Preview Grid Schema (Review Only)')
    dialog.get_by_text('Committed grid metadata review only. No SQL writes or workspace Apply.', exact=True).wait_for()
    assert page.evaluate('window.gridRequests') == [dict(pageId=1100, childTabId=1101, expectedRevision='mock-committed-revision')]
    assert dialog.get_by_role('button', name='Original', exact=True).count() == 0
    assert dialog.get_by_role('button', name='Compare', exact=True).count() == 0
    assert dialog.get_by_role('button', name='Apply', exact=False).count() == 0
    assert json.loads(dialog.locator('pre').inner_text()) == fixture
    page.screenshot(path=str(evidence / 'Department-Grid-Review-Mock-Browser.png'))
    with page.expect_download() as download:
        dialog.get_by_role('button', name='Download Grid Metadata JSON').click()
    downloaded = download.value
    assert downloaded.suggested_filename == 'grid-1011.schema.json'
    assert json.loads(downloaded.path().read_text()) == fixture
    assert not errors, errors
    browser.close()
print('PASS actual Chromium preview dialog and JSON download; mock API only; no workspace Apply; 0 browser errors.')
