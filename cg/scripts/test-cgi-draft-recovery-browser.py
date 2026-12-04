"""Real Chromium / actual Designer bundle; storage and HTTP are controlled fixtures, not SQL."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

bundle = Path(os.environ['GUD_BROWSER_TMP'])
DOC = 'smartoffice-code-generator-doc-v1'
RECOVERY = DOC + ':recovery'
ATTEMPT = 'smartoffice-designer-save-attempt:default'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM', '/usr/bin/chromium'),
                                 headless=True, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 960})
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_content('<html><body><div id="root"></div></body></html>')
    page.add_style_tag(path=str(bundle / 'app.css'))
    page.evaluate('''() => {
        window.storage = new Map([['mini-ui-autosave','on']]);
        window.failCheckpoint = false; window.mode = 'conflict'; window.posts = [];
        Object.defineProperty(window, 'localStorage', {value: {
          getItem: k => storage.get(k) ?? null,
          setItem: (k,v) => { if (failCheckpoint && k === 'smartoffice-code-generator-doc-v1') throw Error('quota fixture'); storage.set(k,String(v)); },
          removeItem: k => storage.delete(k)
        }});
        window.fetch = async (url, options) => {
          const path = url.replace('/api','');
          const reply = (status,data) => ({ok: status === 200,status,json: async()=>data});
          if (path === '/designer/final-save') {
            const data = JSON.parse(options.body); posts.push(data);
            if (mode === 'conflict') return reply(409,{message:'Stale revision fixture'});
            if (mode === 'retry' && posts.length === 2) return reply(503,{message:'Lost response fixture'});
            const keys = new Set(['PageID','TabID','SectionID','LayoutID','ParentLayoutID','GridID','OpenTabId','SourceID','ParentSourceId','ChildTabId']);
            window.saved = JSON.parse(JSON.stringify(data),(k,v)=>keys.has(k)&&typeof v==='number'&&v<0?200000-v:v);
            saved.Revisions=Object.fromEntries(saved.AppPages.map(p=>[p.PageID,'fixture-revision']));
            return reply(200,saved);
          }
          if (window.saved && path.startsWith('/designer/pages/')) return reply(200,saved);
          if (window.saved && ['/designer/pages','/designer/designs'].includes(path)) return reply(200,saved.AppPages);
          return reply(200,[]);
        };
    }''')
    page.add_script_tag(path=str(bundle / 'bundle.js'))
    page.get_by_role('button', name='New design', exact=True).click()
    page.locator('#new-page-name').fill('RecoveryFixture')
    page.get_by_role('button', name='Create', exact=True).click()
    page.get_by_role('button', name='Popup', exact=True).click()
    props = page.locator('.p-section').filter(has_text='Popup Properties')
    props.locator('select').nth(0).select_option('8330')
    props.locator('select').nth(1).select_option('AddEdit')
    page.get_by_role('tab', name='UI Structure').click()
    page.get_by_role('button', name='SectionDetail', exact=True).click()
    page.get_by_role('tab', name='DbColumn').click()
    page.get_by_role('button', name='Add Address Type to selected section').click()
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    assert page.evaluate('(k)=>storage.has(k)', RECOVERY)
    assert page.evaluate('posts.length') == 0
    page.evaluate('window.restartDesigner()')
    page.locator('.control-node').filter(has_text='Address Type').wait_for()
    assert page.evaluate('posts.length') == 0
    print('PASS: local draft survives immediate pagehide/reopen; no HTTP write before Final Save', flush=True)
    page.get_by_role('button', name='Final Save', exact=True).first.click()
    page.wait_for_function('posts.length===1')
    page.wait_for_function('(k)=>!storage.has(k)', arg=ATTEMPT)
    assert page.evaluate('(k)=>storage.has(k)', RECOVERY)
    assert page.locator('.control-node').count() == 1
    print('PASS: stale-revision HTTP response retains draft; no unresolved retry for known conflict', flush=True)
    page.evaluate("mode='retry'; failCheckpoint=true")
    page.get_by_role('button', name='Final Save', exact=True).first.click()
    page.wait_for_function('posts.length===3')
    page.wait_for_function("document.body.innerText.includes('browser recovery checkpoint remains unresolved')")
    assert page.evaluate('JSON.stringify(posts[1])===JSON.stringify(posts[2])')
    assert page.evaluate('(k)=>storage.has(k)', ATTEMPT)
    assert page.evaluate('(k)=>storage.has(k)', RECOVERY), 'Recovery must remain when committed local checkpoint fails'
    assert not errors, errors
    print('PASS: identical request replay after 503; failed browser checkpoint retains draft and receipt', flush=True)
    browser.close()
