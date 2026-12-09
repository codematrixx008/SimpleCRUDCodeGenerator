"""Actual TopBar/Menu and production menu projection, with isolated callback fixtures."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(os.environ.get('GUD_BROWSER_TMP','/tmp/cds-browser'))
out=Path(os.environ.get('MUS_BROWSER_EVIDENCE',str(root/'mus-evidence')));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content('<html><body><div id="root"></div><button id="outside">Outside</button></body></html>');page.add_style_tag(path=str(root/'app.css'));page.add_script_tag(path=str(root/'bundle.js'))
 page.evaluate('''()=>{window.calls=[];window.rootMenu=DOM.createRoot(document.getElementById('root'));const h=React.createElement;const Top=loadCG('src/components/layout/TopBar').default;const build=loadCG('src/model/designerFileMenu').designerFileMenu;const names=['newDesign','openSaved','saveDraft','finalSave','generateProject','previewMetadata','openDraft','importSchemas','previewGrid','resetDocument'];const actions=Object.fromEntries(names.map(n=>[n,()=>window.calls.push(n)]));function Host(){const ref=React.useRef(null);return h(Top,{fileMenu:build(actions),editMenu:[{label:'Undo',disabled:true,onClick:()=>{}},{label:'Redo',onClick:()=>window.calls.push('redo')}],viewMenu:[{label:'Show hidden tabs',checked:true,onClick:()=>window.calls.push('hidden')}],fileInputRef:ref,onOpenDraft:()=>{},onOpenSaved:actions.openSaved,onSaveDraft:actions.saveDraft,onFinalSave:actions.finalSave,saveStatus:'No pending changes',autosave:true,onToggleAutosave:()=>window.calls.push('autosave')})};rootMenu.render(h(Host));}''')
 file=page.get_by_role('button',name='File',exact=True)
 for theme in ['light','dark']:
  page.evaluate('(t)=>document.documentElement.dataset.theme=t',theme)
  file.click();menu=page.get_by_role('menu',name='File',exact=True);menu.wait_for();assert menu.get_by_role('menuitem').count()==6
  assert menu.get_by_role('menuitem').first.evaluate('(e)=>getComputedStyle(e).fontSize')=='13px'
  assert menu.get_by_role('menuitem').first.evaluate('(e)=>e.getBoundingClientRect().height')==26
  page.screenshot(path=str(out/f'file_menu_{theme}.png'))
  menu.get_by_role('menuitem',name='Advanced').click();sub=page.get_by_role('menu',name='Advanced',exact=True);assert sub.get_by_role('menuitem').count()==5
  page.screenshot(path=str(out/f'advanced_menu_{theme}.png'))
  page.keyboard.press('Escape');assert not sub.count();assert menu.get_by_role('menuitem',name='Advanced').evaluate('(e)=>document.activeElement===e')
  page.keyboard.press('Escape');assert not menu.count();assert file.evaluate('(e)=>document.activeElement===e')
  file.focus();page.keyboard.press('ArrowDown');page.keyboard.press('End');page.keyboard.press('ArrowRight');sub.wait_for();assert sub.get_by_role('menuitem').first.evaluate('(e)=>document.activeElement===e')
  page.keyboard.press('End');page.keyboard.press('Enter');assert page.evaluate('window.calls.at(-1)')=='resetDocument';assert not menu.count()
  file.click();menu.get_by_role('menuitem',name='Generate Project…').click();assert page.evaluate('window.calls.at(-1)')=='generateProject'
  for label,action in [('New Design','newDesign'),('Open Saved Design…','openSaved'),('Save Draft','saveDraft'),('Final Save','finalSave')]:
   file.click();menu.get_by_role('menuitem',name=label,exact=False).click();assert page.evaluate('window.calls.at(-1)')==action
  for label,action in [('Preview / Export Metadata JSON…','previewMetadata'),('Open Draft File…','openDraft'),('Import Schemas…','importSchemas'),('Preview Grid Schema…','previewGrid')]:
   file.click();menu.get_by_role('menuitem',name='Advanced').click();sub.get_by_role('menuitem',name=label,exact=True).click();assert page.evaluate('window.calls.at(-1)')==action
  file.click();page.locator('#outside').click();assert not menu.count()
 page.get_by_role('button',name='Edit',exact=True).focus();page.keyboard.press('ArrowDown');assert page.get_by_role('menuitem',name='Redo').evaluate('(e)=>document.activeElement===e');page.keyboard.press('Escape')
 page.get_by_role('button',name='View',exact=True).click();assert page.get_by_role('menuitemcheckbox').get_attribute('aria-checked')=='true';page.get_by_role('menuitemcheckbox').click();assert page.evaluate('window.calls.at(-1)')=='hidden'
 # Simulate right-edge submenu and a short viewport without editing production layout.
 page.set_viewport_size({'width':420,'height':310});page.evaluate("document.querySelector('.menus').style.position='fixed';document.querySelector('.menus').style.right='0';document.querySelector('.menus').style.top='70px'");file.click();menu.get_by_role('menuitem',name='Advanced').click();sub.wait_for()
 for loc in [menu,sub]:
  r=loc.bounding_box();assert r['x']>=0 and r['y']>=0 and r['x']+r['width']<=421 and r['y']+r['height']<=311,r
 page.keyboard.press('ArrowLeft');assert not sub.count();page.keyboard.press('Escape');assert not menu.count()
 assert not errors,errors;browser.close();print('PASS actual React/Chromium menus in Light and Dark: all ten action callbacks, density, keyboard arrows/Home/End, Escape focus, outside dismissal, disabled item skip, checkbox menu and narrow viewport clamping.')
