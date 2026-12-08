"""Actual reviewed section host templates + actual BsSectionGrid; mock adapter/form/API. No SQL/native generator."""
import os,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(os.environ.get('RSG_HOST_TMP',str(Path(tempfile.gettempdir())/'rsg-host-final')))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1200,'height':800}); page.set_default_timeout(3000)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content('<html><body><div id="root"></div></body></html>')
    for host in ['PhoneNumbersSection','PostalAddressesSection','BsDialogBox']:page.add_style_tag(path=str(out/(host+'.css')))
    page.add_style_tag(content="*, *::before, *::after { box-sizing: border-box; }")
    page.add_script_tag(path=str(out/'bundle.js'))
    def mount(host,mode,opts):
        page.evaluate('([h,m,o])=>window.mountHost(h,m,o)',[host,mode,opts]);page.get_by_test_id('grid').wait_for()
    def action(n):return page.get_by_role('button',name=n,exact=True)
    for host in ['PhoneNumbersSection','PostalAddressesSection']:
        for mode in ['popup','inline','inline-outside']:
            mount(host,mode,{'allowAdd':True,'allowEdit':True,'allowDelete':True})
            if mode=='popup':action('add').click()
            page.get_by_test_id('form').wait_for();assert page.get_by_text('Add new').is_visible()
            action('Save fixture').click();page.wait_for_timeout(80)
            action('edit').click();assert page.get_by_text('Edit 7').is_visible()
            action('Save fixture').click();page.wait_for_timeout(80)
            action('edit').click();assert page.get_by_text('Edit 7').is_visible()
            action('Cancel fixture').click();page.wait_for_timeout(80)
            if mode=='popup':assert page.get_by_test_id('form').count()==0
            else:assert page.get_by_text('Add new').is_visible()
            action('delete').click();page.wait_for_timeout(80)
            print('PASS',host,mode,'add/edit/cancel/save/delete with mock form/API',flush=True)
        mount(host,'inline',{'allowAdd':False,'allowEdit':True,'allowDelete':False})
        assert action('add').count()==0 and action('delete').count()==0 and page.get_by_test_id('form').count()==0
        action('edit').click();assert page.get_by_text('Edit 7').is_visible();action('Cancel fixture').click();assert page.get_by_test_id('form').count()==0
        mount(host,'popup',{'allowAdd':True,'allowEdit':False,'allowDelete':False,'width':720,'height':480,'position':'Right','showCloseButton':False,'closeOnEscape':False,'closeOnOutsideClick':False})
        assert action('edit').count()==0 and action('delete').count()==0
        action('add').click();dialog=page.get_by_role('dialog');dialog.wait_for();box=dialog.bounding_box();assert abs(box['width']-720)<1 and abs(box['height']-480)<1 and box['x']>400,box
        assert not dialog.locator('.modal-dialog-close').is_visible()
        dialog.press('Escape');assert dialog.is_visible();page.mouse.click(10,10);assert dialog.is_visible();action('Cancel fixture').click();dialog.wait_for(state='detached')
        mount(host,'popup',{'closeOnEscape':True,'closeOnOutsideClick':True});action('add').click();dialog.wait_for();dialog.press('Escape');dialog.wait_for(state='detached')
        action('add').click();dialog.wait_for();page.mouse.click(10,10);dialog.wait_for(state='detached')
        # Existing dirty-state guard must still run before external close.
        action('add').click();dialog.wait_for();action('Mark dirty').click();page.evaluate('window.confirm=()=>false');dialog.press('Escape');assert dialog.is_visible()
        page.evaluate('window.confirm=()=>true');dialog.press('Escape');dialog.wait_for(state='detached')
        print('PASS',host,'disabled actions, dimensions, position, close policies and dirty guard',flush=True)
    events=page.evaluate('window.events');assert len([e for e in events if e[0]=='delete'])==6 and len([e for e in events if e[0]=='refresh'])==18,events
    assert not errors,errors
    browser.close();print('PASS 6 lifecycle combinations + 2 policy groups; zero page errors; mocked API/form only.')
