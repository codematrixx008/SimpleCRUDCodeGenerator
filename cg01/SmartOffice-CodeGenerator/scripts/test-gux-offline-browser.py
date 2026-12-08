"""Actual React/Chromium screenshots with isolated mock API responses (no live SQL or target writes)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, json
root=Path(os.environ.get('GUD_BROWSER_TMP','/tmp/cds-browser'))
out=Path(os.environ.get('GUX_BROWSER_EVIDENCE',str(root/'gux-evidence')));out.mkdir(parents=True,exist_ok=True)
from reference_roots import reference_root
base=reference_root()
paths=['client/src/modules/departments/pages/DepartmentList.tsx','client/src/modules/departments/pages/DepartmentDetail.tsx']
paths += [p.relative_to(base).as_posix() for p in sorted((base/'client/src/modules/departments').rglob('*')) if p.is_file() and p.relative_to(base).as_posix() not in paths]
paths += [p.relative_to(base).as_posix() for p in sorted((base/'server/ptsOffice.Api/Modules/Departments').rglob('*.cs'))]
paths += [p.relative_to(base).as_posix() for p in sorted((base/'client/src/modules/phoneNumbers').rglob('*.tsx'))]
paths=list(dict.fromkeys(paths)); assert len(paths)>=18
# Actual BaseProject text, with simulated proposed differences; not a live generation result.
files=[]
for i,p in enumerate(paths[:19]):
 text=(base/p).read_text(encoding='utf-8-sig'); status='Untracked' if i<9 else 'Unchanged'; generated=text if status=='Unchanged' else text.replace('import ', 'import ',1)
 if status=='Untracked':
  if i==0:
   lines=text.splitlines(True)
   if len(lines)>1: lines[0],lines[1]=lines[1],lines[0]
   generated=''.join(lines)
  else: generated='// Preview fixture: proposed source change\n'+text
 files.append(dict(changeId=f'f{i}',templateId='R06' if i==0 else 'R04',relativePath=p,status=status,originalContent=text,generatedContent=generated,originalHash='fixture-original',generatedHash='fixture-generated',ownership='BaseCopy'))
files.append(dict(changeId='sql',templateId='SQL01',relativePath='database/Review/GeneratedMetadata/page-1100-grid-1011.sql',status='New',originalContent=None,generatedContent='-- REVIEW ONLY\n-- Example generated metadata SQL artifact (test fixture)\n',originalHash=None,generatedHash='fixture-sql',ownership='Untracked'))
for f in files: f.update(ownerDesignPageId=1100,contributorPageIds=[1100])
required=[f['changeId'] for f in files if f['status']=='Untracked']
changes=[dict(f,artifactId=f['changeId'],contentKind='Text',operation='Write',currentContent=f['originalContent'],currentHash=f['originalHash'],requiredChangeIds=[x for x in required if x!=f['changeId']] if f['status']=='Untracked' else []) for f in files]
registrations=[dict(relativePath='client/src/app/config/sidebarMenu.ts',status='Reused',message='Matching authored registration reused; existing menu label and order preserved.',dependencies=['client/src/modules/departments/module.ts']),dict(relativePath='server/ptsOffice.Api/Infrastructure/OpenApi/ApiContractOperationFilter.cs',status='Review',message='Review module-specific OpenAPI mapping; no change.',dependencies=[])]
active=dict(workspaceId='test',name='SmartOffice',rootPath='E:\\testcg',mode='Existing',revision=1,targetContract='SmartOffice-BaseProject-v1',metadataScope='test',overrides=dict(modules={},artifacts={}))
preview=dict(workspaceId='test',workspaceRevision=1,pageId=None,scope='Project',designs=[dict(pageId=1100,pageKey='Departments',status='Eligible',reason='fixture')],targetRoot=active['rootPath'],metadataRevision='fixture',files=files,reviewNotes=['Unclassified metadata note retained verbatim.'],registrations=registrations,hostFingerprint='fixture-review-fingerprint',canApply=True,approval=dict(scope='Project',workspaceId='test',workspaceRevision=1,previewId='p',fingerprint='f',planFingerprint='p',expiresUtc='2099-01-01',diagnostics=[dict(code='INFO_FIXTURE',severity='info',message='Successful internal check; details only.')],changes=changes))
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1600,'height':1000});page.set_default_timeout(6000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content('<html><body><div id="root"></div></body></html>');page.evaluate("()=>{const m=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}})}")
 page.add_style_tag(path=str(root/'app.css'))
 page.evaluate('''({active,preview})=>{window.fixture=preview;window.calls=[];window.fetch=async(url,options)=>{window.calls.push([url,options.method,options.body]);let data=url.endsWith('/workspaces/local-setup')?{activeWorkspace:active,registered:[],restoreError:null}:url.endsWith('/designer/pages')?[{PageID:1100,PageName:'Departments',PageTitle:'Departments',IsActive:true,PrimaryTableID:1}]:url.endsWith('/generation/fresh-models/preview')?window.fixture:[];return {ok:true,status:200,json:async()=>data}};document.documentElement.dataset.theme='light';}''',dict(active=active,preview=preview))
 page.add_script_tag(path=str(root/'bundle.js'));page.evaluate("mountCG('generation')");page.get_by_role('button',name='Generate / Refresh').wait_for()
 def screenshot(label):
  for theme in ['light','dark']:
   page.evaluate('(theme)=>document.documentElement.dataset.theme=theme',theme)
   page.screenshot(path=str(out/f'{label}_{theme}.png'))
 screenshot('01_ready_to_generate')
 page.get_by_role('button',name='Generate / Refresh').click();page.get_by_label('Side-by-side source difference').wait_for()
 assert page.locator('.review-dock-workspace').evaluate('(e)=>e.classList.contains("bottom-unpinned")')
 assert page.get_by_role('button',name='Apply Selected (0)').is_disabled();assert page.locator('.fresh-summary').inner_text().find('0 Modified')==-1
 assert page.locator('.tree-view-row').first.evaluate('(el)=>el.getBoundingClientRect().height')==23
 assert page.locator('.generation-workspace').evaluate('(e)=>getComputedStyle(e).fontSize')=='13px'
 metrics=page.locator('.generation-workspace').evaluate('(el)=>({modal:el.getBoundingClientRect().height,review:el.querySelector(".review-dock-document").getBoundingClientRect().height})');print('Default review area share',round(metrics['review']/metrics['modal']*100,1),'%')
 screenshot('02_default_compare')
 # Hidden advanced controls, explicit selection remains mandatory.
 assert not page.get_by_text('Ownership:',exact=False).filter(visible=True).count()
 page.get_by_role('button',name='Review',exact=True).click();page.get_by_text('Ownership:',exact=False).filter(visible=True).first.wait_for();screenshot('03_file_review')
 page.get_by_label('Include in Apply').check();assert page.get_by_role('button',name='Apply Selected (9)').is_disabled()
 page.get_by_label('Resolution',exact=False).select_option('AcceptGenerated');assert page.get_by_role('button',name='Apply Selected (9)').is_disabled() # coherence still required
 page.get_by_role('button',name='Review manual merge').click();page.get_by_label('Reviewed merged source').wait_for();page.get_by_role('button',name='Cancel merge edit').click();assert not page.get_by_label('Reviewed merged source').count()
 page.get_by_role('button',name='Review Changes').click();page.get_by_role('tabpanel').get_by_text('File review required',exact=False).first.wait_for();screenshot('04_issues')
 page.get_by_role('button',name='Go to file').first.click();assert page.get_by_role('button',name='Review',exact=True).get_attribute('aria-expanded')=='true'
 page.get_by_role('tab',name='Details').click();page.get_by_text('Shared registration / metadata SQL (2)',exact=True).click();assert 'Matching authored registration reused' in page.get_by_role('tabpanel').inner_text();page.get_by_text('Metadata review notes (1)',exact=True).click();assert 'Unclassified metadata note' in page.get_by_role('tabpanel').inner_text();screenshot('05_details')
 page.get_by_role('tab',name='Summary').click();screenshot('06_summary')
 page.get_by_role('button',name='Auto-hide preview output').click();page.mouse.move(1500,40)
 # Filter and search retain access to unchanged files.
 page.get_by_label('Filter files',exact=True).click();page.get_by_label('Show unchanged').check();page.get_by_label('Filter file status').select_option('Unchanged');screenshot('07_file_filter')
 page.mouse.click(1400,130);page.get_by_label('Filter files',exact=True).click();page.get_by_label('Filter file status').select_option('');page.get_by_label('Show unchanged').uncheck();page.mouse.click(1400,130)
 page.get_by_label('Search file paths').fill('page-1100-grid-1011.sql');page.get_by_role('treeitem',name='page-1100-grid-1011.sql',exact=False).click();page.get_by_label('Source code').wait_for();assert page.get_by_text('Review-only SQL',exact=False).is_visible();screenshot('08_new_sql_source')
 page.get_by_label('Project actions').click();page.get_by_role('button',name='History',exact=True).click();page.get_by_text('No matching transaction history.').wait_for();page.get_by_role('button',name='Close history').click()
 # Simulated backend error: auto-expand Issues; still cannot apply.
 page.evaluate("window.fixture={...window.fixture,canApply:false,approval:{...window.fixture.approval,diagnostics:[{code:'METADATA_REVIEW',severity:'error',message:'Fixture: committed metadata requires correction before Apply.'}]}}");page.get_by_role('button',name='Generate / Refresh').click();page.get_by_role('tabpanel').get_by_text('METADATA_REVIEW',exact=False).wait_for();assert page.get_by_role('button',name='Apply Selected (0)').is_disabled();screenshot('09_blocking_issue')
 assert not any('/apply' in x[0] or '/resolve' in x[0] for x in page.evaluate('window.calls'));assert not errors,errors
 print('PASS GUX real React/Chromium, two themes, 9 screenshot states, collapsed Review Center, issue navigation, details, filter, SQL, manual merge UI, coherence/explicit approval gates, history, blocking auto-expand; zero target writes.')
 browser.close()
