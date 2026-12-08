"""Controlled React file-tree benchmark. No SQL, actual C# rendering or native disk timing."""
import json,os,time
from pathlib import Path
from playwright.sync_api import sync_playwright
harness=Path(os.environ['GUD_BROWSER_TMP'])
active=dict(workspaceId='gow-scale',name='Review scale fixture',rootPath='E:/generated',mode='GenerationOnly',revision=1,targetContract='SmartOffice-BaseProject-v1',metadataScope='DefaultConnection',outputStorage='LocalFolder',overrides=dict(modules={},artifacts={}))
def fixture(count):
    roots=[];changes=[];files=[]
    for i in range(count):
        page=1100+i;key=f'module{i}';roots.append(dict(pageId=page,pageKey=key,reasons=['ExplicitInclude']))
        for j in range(23):
            path=f'client/src/modules/{key}/file{j}.ts' if j<14 else f'server/ptsOffice.Api/Modules/Module{i}/Data/File{j}.cs';cid=f'{i}-{j}'
            change=dict(changeId=cid,artifactId=cid,relativePath=path,status='Create',currentHash=None,currentContent=None,generatedContent='// fixture source',generatedHash='fixture',operation='Write',contentKind='Text',requiredChangeIds=[],groupId=f'group-{i}')
            changes.append(change);files.append(dict(change,templateId=f'R{j+1:02}' if j<14 else f'B{j-13:02}',status='New',originalContent=None,originalHash=None,ownerDesignPageId=page))
    plan=dict(metadataFingerprint='fixture',roots=roots,catalog=[dict(pageId=r['pageId'],pageKey=r['pageKey'],status='Candidate',reason='fixture') for r in roots],retirementReviewPageIds=[],blockedPageIds=[])
    approval=dict(scope='Project',workspaceId=active['workspaceId'],workspaceRevision=1,previewId='fixture',fingerprint='fp',planFingerprint='p',expiresUtc='2099-01-01',changes=changes,diagnostics=[])
    return dict(workspaceId=active['workspaceId'],workspaceRevision=1,targetRoot=active['rootPath'],pageId=None,scope='Project',metadataRevision='fixture',mode='GenerationOnly',emissionProfile='AR03',outputPlan=plan,targetIntegrationStatus='NotVerified',canApply=False,canExport=True,canPublish=True,files=files,reviewNotes=[],registrations=[],projectIssues=[],approval=approval)
rows=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('GUD_CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
    for count in [1,10,50]:
        p=b.new_page(viewport={'width':1500,'height':1000});p.set_default_timeout(20000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_content('<html><body><div id="root"></div></body></html>');p.add_style_tag(path=str(harness/'app.css'))
        p.evaluate('''({active,fixture})=>{const m=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}});window.requests=0;window.fetch=async(url,o)=>{let value=[];if(url.endsWith('/workspaces/local-setup'))value={activeWorkspace:active,registered:[active]};else if(url.endsWith('/workspaces/gow-scale'))value=active;else if(url.endsWith('/output-preview')){requests++;value=fixture;}else if(url.endsWith('/output-action'))value={openFolder:false};return {ok:true,status:200,json:async()=>value};};}''',dict(active=active,fixture=fixture(count)))
        p.add_script_tag(path=str(harness/'bundle.js'));p.evaluate("mountCG('generation')")
        measurements=[]
        for run in range(2):
            start=time.perf_counter();p.get_by_role('button',name='Generate Preview').click();p.wait_for_function('(n)=>window.requests===n',arg=run+1)
            p.get_by_text(f'Generated files ({count*23})',exact=True).wait_for();p.wait_for_function('(n)=>document.querySelectorAll("input[aria-label^=\\"Select \\"]").length===n',arg=count*23)
            measurements.append(round((time.perf_counter()-start)*1000,1))
        assert not errors,errors
        rows.append(dict(designs=count,fixtureFiles=count*23,initialMs=measurements[0],repeatMs=measurements[1]))
        p.close()
    b.close()
print(json.dumps(dict(kind='controlled React browser only; synthetic inputs, no native rendering/SQL/filesystem measurement',results=rows),indent=2))
