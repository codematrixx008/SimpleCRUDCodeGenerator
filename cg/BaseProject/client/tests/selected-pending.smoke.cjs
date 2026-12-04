const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const {randomUUID}=require('node:crypto');const{execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const f=JSON.parse(fs.readFileSync(process.env.PTS_TEST_FIXTURE,'utf8'));
const api=process.env.PTS_TEST_API_URL||'http://127.0.0.1:5089',app=process.env.PTS_TEST_APP_URL||'http://127.0.0.1:5173';
process.env.PTS_TEST_API=api+'/api';process.env.PTS_TEST_APP=app;process.env.PTS_TEST_PASSWORD=f.password;
const {client}=require('./account-test.cjs');
const out=path.dirname(process.env.PTS_TEST_FIXTURE),checks=[];
const check=(ok,name)=>{assert.ok(ok,name);checks.push({name,status:'Pass'});console.log('PASS:',name);};
const status=async(p,expected,name)=>{const r=await p;assert.equal(r.status,expected,JSON.stringify(r.value));check(true,name);return r.value;};
const owner={entityTypeId:f.entityTypeId,entityId:String(f.employeeId)};
const query=new URLSearchParams(owner).toString();
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
const sql=text=>{
 const file=path.join(out,'probe.sql');fs.writeFileSync(file,text);
 const dotnet=process.env.PTS_TEST_DOTNET||'dotnet';
 const dll=path.resolve(__dirname,'../../server/tests/SelectedPending.Smoke/bin/Release/net8.0/SelectedPending.Smoke.dll');
 return JSON.parse(execFileSync(dotnet,[dll,'--sql',process.env.PTS_TEST_FIXTURE,file],{encoding:'utf8',env:{...process.env,PTS_TEST_DISPOSABLE_SQL:'1'}}).trim());
};
function batch(items){const form=new FormData();form.set('manifest',JSON.stringify(items.map(x=>({clientFileId:x.id,title:x.name}))));for(const x of items)form.append('file_'+x.id,new Blob([x.bytes]),x.name);return form;}
const grid=(id,columns,context=owner)=>({GridId:id,PageNumber:1,PageSize:200,IncludeSchema:true,ContextIds:context,ColumnIds:columns});
async function run(){
 if(process.env.PTS_TEST_BROWSER_ONLY==='1'){await browserCases();return;}
 const op=client(),other=client(),anon=client();
 await status(op.login(f.userCode,f.password),200,'AUTH login accepts the existing cookie/password contract');
 await status(other.login(f.otherCode,f.password),200,'AUTH separate account session');
 sql("DELETE FROM dbo.UserRecoveryRequests; SELECT 1 AS reset;");
 for(const name of fs.readdirSync(process.env.PTS_TEST_MAIL)){const file=path.join(process.env.PTS_TEST_MAIL,name);if(fs.statSync(file).isFile()&&name.endsWith('.eml'))fs.unlinkSync(file);}
 await status(anon.request('/auth/forgot-password',{method:'POST',body:{identifier:f.otherCode},verify:false}),400,'AUTH recovery requires CSRF even when anonymous');
 const unknown=await status(anon.request('/auth/forgot-password',{method:'POST',body:{identifier:'NO-SUCH-CLOSURE-USER'}}),202,'AUTH unknown recovery returns generic acknowledgement');
 const known=await status(anon.request('/auth/forgot-password',{method:'POST',body:{identifier:f.otherCode}}),202,'AUTH eligible recovery uses same acknowledgement');
 check(JSON.stringify(unknown)===JSON.stringify(known),'AUTH no account/delivery detail in public recovery response');
 await status(anon.request('/auth/forgot-password',{method:'POST',body:{identifier:''}}),422,'AUTH malformed recovery request rejected');
 const s=await status(op.request('/grids/query',{method:'POST',body:grid(1026,[84902,84903,84908,84909,84910,84911],{userId:f.userId})}),200,'AUTH selected-user session metadata uses GridId');
 check(s.Data.Rows.some(r=>r['84911']===true),'AUTH current session has a safe display indicator');
 check(s.Data.Rows.some(r=>r['84909']&&r['84910']),'AUTH new session device and UTC activity available');
 check(!JSON.stringify(s).includes('SessionId')&&!JSON.stringify(s).includes('PasswordHash'),'AUTH session credentials are never projected');
 await status(other.request('/grids/query',{method:'POST',body:grid(1026,[84909],{userId:f.userId})}),403,'AUTH existing operator gate remains enforced');
 await status(anon.login('NO-SUCH-CLOSURE-USER',f.password),401,'AUTH unknown login is rejected');
 const history=sql('SELECT COUNT(*) AS n FROM dbo.UserSignInEvents WHERE UserId IS NULL AND Outcome=\'Failed\' AND LEN(CorrelationId)>0;');
 check(history[0].n>0,'AUTH unidentified sign-in correlation persists without a fabricated user');
 const failures=sql(`SELECT COUNT(*) AS n FROM dbo.UserSignInEvents WHERE UserId=${f.userId} AND Outcome='Succeeded' AND LEN(CorrelationId)>0;`);
 check(failures[0].n>0,'AUTH successful sign-in correlation persists');
 const operation=randomUUID(),bad=randomUUID();
 const mixed=await status(op.request('/documents/batch?'+query,{method:'POST',body:batch([{id:operation,name:'closure.png',bytes:png},{id:bad,name:'invalid.txt',bytes:Buffer.from('invalid file')}])}),200,'FILE mixed batch returns explicit per-file results');
 check(mixed.succeeded===1&&mixed.failed===1&&mixed.results.length===2,'FILE keep-successes policy distinguishes mixed outcomes');
 const doc=mixed.results.find(x=>x.status==='succeeded').documentId;
 const again=await status(op.request('/documents/batch?'+query,{method:'POST',body:batch([{id:operation,name:'closure.png',bytes:png}])}),200,'FILE retry accepts same operation reference');
 check(again.results[0].documentId===doc,'FILE lost-response retry cannot create a duplicate');
 const clash=await status(op.request('/documents/batch?'+query,{method:'POST',body:batch([{id:operation,name:'changed.png',bytes:Buffer.concat([png,Buffer.from('changed')])}])}),200,'FILE conflicting per-file attempt is reported in batch result');
 check(clash.failed===1,'FILE same operation with different content is rejected');
 const foreignQuery=new URLSearchParams({entityTypeId:f.entityTypeId,entityId:String(f.otherEmployeeId)}).toString();
 await status(op.request('/documents/batch?'+foreignQuery,{method:'POST',body:batch([{id:randomUUID(),name:'foreign.png',bytes:png}])}),403,'FILE foreign owner cannot accept uploads');
 const record=await status(op.request('/documents/'+doc+'?'+query),200,'FILE accepted batch links the existing document record');
 const replace=new FormData();replace.set('rowVersion',record.rowVersion);replace.set('file',new Blob([Buffer.concat([png,Buffer.from('v2')])]),'version2.png');
 await status(op.request(`/documents/${doc}/replace-file?${query}`,{method:'POST',body:replace}),200,'FILE replace appends retained content');
 let versions=await status(op.request('/grids/query',{method:'POST',body:grid(1030,[85502,85505,85506,85509,85511])}),200,'FILE versions list is owner-scoped GridId');
 let rows=versions.Data.Rows.filter(x=>x['85502']===doc);check(rows.length===2,'FILE both initial and replaced versions remain visible');
 const oldest=rows.find(x=>x['85505']===1);
 const bytes=await op.request(`/documents/versions/${oldest['85501']}/content?${query}`);check(bytes.status===200,'FILE older content is still downloadable');
 await status(other.request(`/documents/versions/${oldest['85501']}/content?${query}`),403,'FILE version ID cannot bypass owner authorization');
 const life=await status(op.request(`/documents/${doc}/lifecycle?${query}`),200,'FILE fetch action concurrency token');
 const restoreOp=randomUUID();
 await status(op.request(`/documents/${doc}/lifecycle/restore-version?${query}`,{method:'POST',body:{rowVersion:life.rowVersion,operationId:restoreOp,versionId:oldest['85501']}}),200,'FILE restore creates a new current version');
 versions=await status(op.request('/grids/query',{method:'POST',body:grid(1030,[85502,85505,85511])}),200,'FILE version grid refresh after restore');
 rows=versions.Data.Rows.filter(x=>x['85502']===doc);check(rows.length===3&&rows.filter(x=>x['85511']).length===1,'FILE restore retains both prior versions and one current marker');
 await status(op.request(`/documents/${doc}/lifecycle/delete?${query}`,{method:'POST',body:{rowVersion:life.rowVersion,operationId:randomUUID()}}),409,'FILE stale action token cannot delete a newer state');
 let current=await op.request(`/documents/${doc}/lifecycle?${query}`);
 await status(op.request(`/documents/${doc}/lifecycle/delete?${query}`,{method:'POST',body:{rowVersion:current.value.rowVersion,operationId:randomUUID()}}),200,'FILE soft delete records restore eligibility');
 await status(op.request(`/documents/versions/${oldest['85501']}/content?${query}`),404,'FILE deleted document hides retained content until restore');
 const deleted=await status(op.request('/grids/query',{method:'POST',body:grid(1031,[84302,84307,84308])}),200,'FILE deleted list uses the same owner-scoped GridId engine');
 check(deleted.Data.Rows.some(x=>x['84301']===doc&&x['84307']&&x['84308']),'FILE deleted row exposes recorded delete/restore dates');
 current=await op.request(`/documents/${doc}/lifecycle?${query}`);
 await status(op.request(`/documents/${doc}/lifecycle/restore?${query}`,{method:'POST',body:{rowVersion:current.value.rowVersion,operationId:randomUUID()}}),200,'FILE eligible soft-deleted document restores to its original owner');
 await status(op.request(`/documents/${doc}?${query}`),200,'FILE restored record returns to active CRUD');
 check(sql(`SELECT COUNT(*) n FROM dbo.DocumentFileVersions WHERE DocumentId=${doc}`)[0].n===3,'FILE delete/restore does not erase version history');
 await status(op.request('/grids/query',{method:'POST',body:grid(1030,[85506],{entityTypeId:f.entityTypeId,entityId:String(f.otherEmployeeId)})}),403,'FILE grid scope rejects foreign owner before SQL results');
 for(let i=0;i<5;i++)await anon.login(f.otherCode,'NotThePassword!123');
 const security=await status(op.request('/users/'+f.otherId+'/security'),200,'AUTH inspect configured lockout result');check(security.failedLoginCount===5&&security.lockedUntilUtc,'AUTH default 5-attempt lockout is preserved');
 await status(op.request('/users/'+f.otherId+'/security/actions',{method:'POST',body:{action:'unlock'}}),200,'AUTH existing authorized unlock remains available');
 let token;
 for(let i=0;i<40&&!token;i++){
   for(const file of fs.readdirSync(process.env.PTS_TEST_MAIL||out)){const name=path.join(process.env.PTS_TEST_MAIL||out,file);if(!fs.statSync(name).isFile())continue;const content=fs.readFileSync(name,'utf8').replace(/=\r?\n/g,'').replace(/=([0-9A-F]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16)));token=content.match(/reset-password#([A-Za-z0-9_-]{43})/)?.[1];if(token)break;}
   if(!token)await new Promise(r=>setTimeout(r,250));
 }
 check(!!token,'AUTH durable recovery queue delivered private one-use reset mail');
 await status(anon.request('/auth/reset-password',{method:'POST',body:{token,password:f.password}}),204,'AUTH recovery confirmation consumes a valid token');
 await status(anon.request('/auth/reset-password',{method:'POST',body:{token,password:f.password}}),422,'AUTH consumed reset token cannot be reused');
 await status(other.request('/auth/me'),401,'AUTH password reset revokes existing sessions');
 const photo1Body=new FormData();photo1Body.set('file',new Blob([png]),'profile-one.png');
 const photo1=await status(op.request('/employee-files/photo',{method:'POST',body:photo1Body}),201,'FILE profile upload stages existing single-slot asset');
 const profileBefore=sql(`SELECT COUNT(*) n FROM dbo.ProfileFileVersions WHERE EmployeeId=${f.employeeId} AND Kind='photo'`)[0].n;
 let employee=await op.request('/employees/'+f.employeeId);
 const savedPhoto=await status(op.request('/employees/'+f.employeeId,{method:'PATCH',body:{rowVersion:employee.value.rowVersion,photoFileId:photo1.fileId}}),200,'FILE normal Employee Save publishes staged photo');
 check(sql(`SELECT COUNT(*) n FROM dbo.ProfileFileVersions WHERE EmployeeId=${f.employeeId} AND Kind='photo'`)[0].n===profileBefore+1,'FILE committed parent save appends exactly one profile version');
 const photo2Body=new FormData();photo2Body.set('file',new Blob([png]),'profile-two.png');
 const photo2=await status(op.request('/employee-files/photo',{method:'POST',body:photo2Body}),201,'FILE second profile asset stages separately');
 check(sql(`SELECT COUNT(*) n FROM dbo.ProfileFileVersions WHERE EmployeeId=${f.employeeId} AND Kind='photo'`)[0].n===profileBefore+1,'FILE abandoned staged asset is absent from committed profile history');
 await status(op.request('/employees/'+f.employeeId,{method:'PATCH',body:{rowVersion:employee.value.rowVersion,photoFileId:photo2.fileId}}),409,'FILE stale parent save cannot publish profile asset');
 employee=await status(op.request('/employees/'+f.employeeId,{method:'PATCH',body:{rowVersion:savedPhoto.rowVersion,photoFileId:photo2.fileId}}),200,'FILE valid parent replacement retains earlier profile association');
 await status(op.request('/employees/'+f.employeeId,{method:'PATCH',body:{rowVersion:employee.rowVersion,photoFileId:photo1.fileId}}),200,'FILE historical profile selection restores only through normal Employee Save');
 const profileRows=await status(op.request('/grids/query',{method:'POST',body:grid(1032,[85805,85806,85812])}),200,'FILE profile history follows owner-scoped GridId');
 check(profileRows.Data.Rows.filter(r=>r['85805']==='photo'&&r['85812']===true).length===1,'FILE repeated profile content still has exactly one current version');
 await status(other.login(f.otherCode,f.password),200,'AUTH reset account can sign in with new password');
 await status(other.request('/employee-files/'+photo1.fileId+'/content'),404,'FILE profile history content cannot bypass existing owner access');

 // Envelope rejection is atomic; per-file errors remain explicit only for a valid envelope.
 const beforeEnvelope=sql('SELECT COUNT(*) n FROM dbo.Documents')[0].n;
 const malformed=batch([{id:randomUUID(),name:'envelope.png',bytes:png}]);malformed.append('undeclared',new Blob([png]),'undeclared.png');
 await status(op.request('/documents/batch?'+query,{method:'POST',body:malformed}),400,'FILE unknown multipart field rejects complete envelope');
 check(sql('SELECT COUNT(*) n FROM dbo.Documents')[0].n===beforeEnvelope,'FILE malformed envelope makes zero document writes');
 await status(op.request('/documents/batch?'+query,{method:'POST',body:batch(Array.from({length:6},(_,i)=>({id:randomUUID(),name:`over-${i}.png`,bytes:png})))}),422,'FILE more than five files is rejected before commits');
 const expired=sql(`UPDATE dbo.Documents SET DeletedUtc=DATEADD(day,-31,SYSUTCDATETIME()),RestoreUntilUtc=DATEADD(day,-1,SYSUTCDATETIME()) WHERE Title='Metadata only'; SELECT TOP 1 DocumentId FROM dbo.Documents WHERE Title='Metadata only';`)[0];
 if(expired){const state=await op.request(`/documents/${expired.DocumentId}/lifecycle?${query}`);await status(op.request(`/documents/${expired.DocumentId}/lifecycle/restore?${query}`,{method:'POST',body:{rowVersion:state.value.rowVersion,operationId:randomUUID()}}),422,'FILE expired restore eligibility returns unavailable safely');}
 const remembered=client();const rememberResponse=await status(remembered.login(f.otherCode,f.password,true),200,'AUTH Remember Me login succeeds');
 sql(`UPDATE dbo.UserSessions SET LastActivityUtc=DATEADD(minute,-2,SYSUTCDATETIME()),ExpiresUtc=DATEADD(second,5,SYSUTCDATETIME()),AbsoluteExpiresUtc=DATEADD(second,12,SYSUTCDATETIME()) WHERE UserId=${f.otherId} AND RevokedUtc IS NULL; SELECT 1 n;`);
 await status(remembered.request('/auth/me'),200,'AUTH valid short-window session accepts activity');
 const activity=sql(`SELECT TOP 1 CONVERT(varchar(40),LastActivityUtc,126) stamp,CASE WHEN ExpiresUtc<=AbsoluteExpiresUtc THEN 1 ELSE 0 END bounded,CASE WHEN LastActivityUtc>DATEADD(second,-10,SYSUTCDATETIME()) THEN 1 ELSE 0 END advanced FROM dbo.UserSessions WHERE UserId=${f.otherId} AND RevokedUtc IS NULL ORDER BY RecordId DESC`)[0];
 check(activity.advanced===1&&activity.bounded===1,'AUTH activity advances without exceeding absolute session lifetime');
 await remembered.request('/auth/me');check(sql(`SELECT TOP 1 CONVERT(varchar(40),LastActivityUtc,126) stamp FROM dbo.UserSessions WHERE UserId=${f.otherId} AND RevokedUtc IS NULL ORDER BY RecordId DESC`)[0].stamp===activity.stamp,'AUTH repeated activity write is throttled');
 sql(`UPDATE dbo.UserSessions SET ExpiresUtc=DATEADD(second,-1,SYSUTCDATETIME()),AbsoluteExpiresUtc=DATEADD(second,-1,SYSUTCDATETIME()) WHERE UserId=${f.otherId} AND RevokedUtc IS NULL; SELECT 1 n;`);
 await status(remembered.request('/auth/me'),401,'AUTH absolute SQL expiry rejects an otherwise valid browser cookie');

 await browserCases();
 fs.writeFileSync(path.join(out,'selected-http-browser-results.json'),JSON.stringify({generatedUtc:new Date().toISOString(),checks,passed:checks.length},null,2));
}

async function signIn(page,route,code,password,remember=false){
 await page.goto(app+route);await page.locator('input[name="userCode"]').fill(code);await page.locator('input[name="password"]').fill(password);
 if(remember)await page.locator('input[name="rememberMe"]').check();
 for(let attempt=0;attempt<14;attempt++){
  const responsePromise=page.waitForResponse(r=>r.url().endsWith('/api/auth/login')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();const response=await responsePromise;
  if(response.status()===429){if(attempt===0)check(true,'AUTH existing shared IP limiter returns safe 429 during repeated test sign-ins');await new Promise(resolve=>setTimeout(resolve,5000));continue;}
  assert.equal(response.status(),200);await page.locator('.topbar-actions .app-navbar-language').waitFor();return;
 }
 throw Error('Authentication limiter did not release its configured window.');
}

async function browserCases(){
 sql(`UPDATE dbo.Employee SET FullName='Verification Employee A' WHERE EmployeeId=${f.employeeId}; UPDATE dbo.Employee SET FullName='Verification Employee B' WHERE EmployeeId=${f.otherEmployeeId}; SELECT 1 AS reset;`);
 const executablePath=process.env.PTS_TEST_BROWSER_EXECUTABLE||chromium.executablePath();
 const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote'],env:{...process.env,LD_LIBRARY_PATH:path.dirname(executablePath)+':'+(process.env.LD_LIBRARY_PATH||'')}});
 try{
  const context=await browser.newContext({viewport:{width:1280,height:900}});const page=await context.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await signIn(page,'/app',f.userCode,f.password);check(true,'NAV/AUTH real browser login and shell initialization');
  const sidebar=page.locator('.app-shell > .sidebar');await sidebar.getByTitle('Expand / collapse navigation').click();
  const expanded=await page.locator('.app-shell').getAttribute('class');await page.reload();await page.locator('.topbar').waitFor();
  check((await page.locator('.app-shell').getAttribute('class')).includes('sidebar-expanded')===expanded.includes('sidebar-expanded'),'NAV sidebar mode survives protected-page refresh');
  await page.keyboard.press('Alt+Shift+H');await page.getByRole('dialog',{name:'Keyboard shortcuts'}).waitFor();await page.waitForFunction(()=>Boolean(document.activeElement?.closest('.Bs-dialog-box[aria-label="Keyboard shortcuts"]')));await page.keyboard.press('Escape');await page.getByRole('dialog',{name:'Keyboard shortcuts'}).waitFor({state:'hidden'});check(true,'NAV shortcut help opens and dismisses with keyboard');
  const search=page.locator('.app-top-search input');await page.waitForFunction(()=>{const input=document.querySelector('.app-top-search input');return input&&!input.disabled;});await page.keyboard.press('Alt+Shift+F');check(await search.evaluate(el=>el===document.activeElement),'NAV global search shortcut focuses its existing control');
  await search.fill('unchanged');await page.keyboard.press('Control+A');check(await search.inputValue()==='unchanged','NAV native editing shortcuts preserve input values');await search.fill('');
  await page.setViewportSize({width:360,height:800});await page.getByRole('button',{name:'Open navigation',exact:true}).click();await page.getByRole('dialog',{name:'Main navigation'}).waitFor();
  await page.keyboard.press('Escape');await page.getByRole('dialog',{name:'Main navigation'}).waitFor({state:'hidden'});check(await page.getByRole('button',{name:'Open navigation',exact:true}).evaluate(el=>el===document.activeElement),'NAV mobile drawer Escape restores trigger focus');
  await page.getByRole('button',{name:'Open navigation',exact:true}).click();await page.getByRole('dialog',{name:'Main navigation'}).getByRole('button',{name:'Roles',exact:true}).click();
  await page.waitForURL(/roles/);await page.getByRole('dialog',{name:'Main navigation'}).waitFor({state:'hidden'});check(await page.getByRole('dialog',{name:'Main navigation'}).count()===0||!await page.getByRole('dialog',{name:'Main navigation'}).isVisible(),'NAV accepted drawer navigation closes the drawer');
  if(process.env.PTS_TEST_NAVIGATION_CHROME_ONLY==='1'){console.log('PASS enabled navigation chrome. Open-record UX assertions remain in the full suite; that feature is intentionally disabled in AppWorkspace.');return;}
  await page.setViewportSize({width:1280,height:900});await page.goto(app+`/app/employee/t/1000/1002/r/${f.employeeId}`);await page.locator('input[name="fullName"]').waitFor();
  await page.locator('input[name="fullName"]').fill('Closure draft A');
  await page.getByRole('button',{name:'Keep open and return to List',exact:true}).click();await page.waitForURL(/1001|\/employee$/);
  const otherRecord=await(await page.request.get(app+'/api/employees/'+f.otherEmployeeId)).json();
  await page.locator('tbody tr').filter({hasText:otherRecord.fullName}).first().dblclick();
  await page.locator('input[name="fullName"]').waitFor();await page.locator('input[name="fullName"]').fill('Closure draft B');
  await page.locator('.app-record-locations').getByRole('button',{name:new RegExp('#'+f.employeeId+'$')}).click();
  await page.waitForURL(new RegExp('/r/'+f.employeeId+'$'));await page.waitForFunction(()=>document.querySelector('input[name="fullName"]')?.value==='Closure draft A');check(await page.locator('input[name="fullName"]').inputValue()==='Closure draft A','NAV parked record A keeps its independent draft');
  await page.locator('.app-record-locations').getByRole('button',{name:new RegExp('#'+f.otherEmployeeId+'$')}).click();await page.waitForURL(new RegExp('/r/'+f.otherEmployeeId+'$'));
  await page.waitForFunction(()=>document.querySelector('input[name="fullName"]')?.value==='Closure draft B');check(await page.locator('input[name="fullName"]').inputValue()==='Closure draft B','NAV parked record B keeps its independent draft');
  check((await page.locator('.app-breadcrumbs').innerText()).length>0,'NAV breadcrumb shows active record/page context');
  const storage=await page.evaluate(()=>Object.entries(localStorage).filter(([key])=>key.startsWith('pts.navigation.v1:')));
  check(!JSON.stringify(storage).includes('Closure draft'),'NAV persistent manifest never serializes unsaved record bodies');
  await page.setViewportSize({width:360,height:800});
  await page.getByRole('button',{name:'Open navigation',exact:true}).click();await page.getByRole('dialog',{name:'Main navigation'}).waitFor();
  for(let i=0;i<12;i++)await page.keyboard.press('Tab');
  check(await page.getByRole('dialog',{name:'Main navigation'}).evaluate(el=>el.contains(document.activeElement)),'NAV native drawer contains keyboard focus');
  await page.getByRole('dialog',{name:'Main navigation'}).getByRole('button',{name:'Roles',exact:true}).click();
  await page.getByRole('alertdialog').waitFor();await page.getByRole('alertdialog').getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByRole('dialog',{name:'Main navigation'}).waitFor();check(page.url().endsWith('/r/'+f.otherEmployeeId),'NAV cancelled dirty mobile navigation retains record and reopens drawer');
  await page.keyboard.press('Escape');await page.getByRole('dialog',{name:'Main navigation'}).waitFor({state:'hidden'});
  await page.setViewportSize({width:768,height:900});
  check(await page.getByRole('button',{name:'Open navigation',exact:true}).evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}),'NAV drawer trigger remains reachable at 768px');
  await page.setViewportSize({width:1280,height:900});

  // Existing dirty route gate, exercised against actual browser history.
  const currentB=page.url();
  await page.locator('.app-breadcrumbs button').click();await page.getByRole('alertdialog').waitFor();
  await page.getByRole('alertdialog').getByRole('button',{name:'Cancel',exact:true}).click();
  check(page.url()===currentB&&await page.locator('input[name="fullName"]').inputValue()==='Closure draft B','NAV cancelled breadcrumb preserves route and draft');
  await page.locator('input[name="email"]').fill('invalid-email');
  await page.evaluate(()=>history.back());await page.getByRole('alertdialog').waitFor();
  await page.getByRole('alertdialog').getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('alertdialog').waitFor({state:'hidden'});
  check(page.url()===currentB&&await page.locator('input[name="fullName"]').inputValue()==='Closure draft B','NAV failed Save during POP retains address and correct draft');
  await page.evaluate(()=>history.back());await page.getByRole('alertdialog').waitFor();await page.getByRole('alertdialog').getByRole('button',{name:'Cancel',exact:true}).click();
  check(page.url()===currentB,'NAV Stay resolves blocked Back without address/UI divergence');
  await page.evaluate(()=>history.back());await page.getByRole('alertdialog').waitFor();await page.getByRole('alertdialog').getByRole('button',{name:'Discard',exact:true}).click();
  await page.waitForURL(new RegExp('/r/'+f.employeeId+'$'));await page.waitForFunction(()=>document.querySelector('input[name="fullName"]')?.value==='Closure draft A');
  check(true,'NAV Discard resolves Back to the correct retained record');
  await page.evaluate(()=>history.forward());await page.getByRole('alertdialog').waitFor();await page.getByRole('alertdialog').getByRole('button',{name:'Save',exact:true}).click();
  await page.waitForURL(new RegExp('/r/'+f.otherEmployeeId+'$'));await page.waitForFunction(()=>document.querySelector('input[name="fullName"]')?.value!=='Closure draft A');
  check(true,'NAV successful Save resolves Forward into the correct record');
  const serverA=await(await page.request.get(app+'/api/employees/'+f.employeeId)).json();check(serverA.fullName==='Closure draft A','NAV successful guarded Save reaches real persistence');
  // Explicit URLs win over the saved manifest, and reload discards only unsaved bodies.
  await page.goto(app+`/app/employee/t/1000/1002/r/${f.employeeId}`);await page.locator('input[name="fullName"]').waitFor();
  check(page.url().endsWith('/r/'+f.employeeId),'NAV explicit record URL wins over previous active record');
  await page.locator('input[name="fullName"]').fill('Never persist this draft');page.once('dialog',d=>d.accept());await page.reload();await page.locator('input[name="fullName"]').waitFor();
  check(await page.locator('input[name="fullName"]').inputValue()!=='Never persist this draft','NAV refresh restores identifiers without pretending unsaved values survive');
  await page.goto(app+'/app');await page.waitForURL(new RegExp('/r/'+f.employeeId+'$'));await page.locator('input[name="fullName"]').waitFor();check(true,'NAV bare application entry restores the validated active record');
  // Actual browser drop and measured transfer UI. Invalid signature passes client extension check, fails server validation.
  await page.getByRole('tab',{name:'Documents',exact:true}).click();
  const queue=page.locator('[aria-label="Multiple file upload"]');await queue.waitFor();
  const transfer=await page.evaluateHandle(({data})=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'browser-good.png',{type:'image/png'}));dt.items.add(new File(['invalid'],'browser-bad.png',{type:'image/png'}));return dt;},{data:png.toString('base64')});
  await queue.locator('.bs-file-upload').dispatchEvent('drop',{dataTransfer:transfer});
  check(await queue.locator('li').count()===2,'FILE real drag/drop creates two queue items');
  await queue.getByRole('button',{name:'Upload / Retry failed files',exact:true}).click();
  await page.waitForFunction(()=>{const q=document.querySelector('[aria-label="Multiple file upload"]');return q&&q.textContent.includes('Succeeded')&&q.textContent.includes('Failed');});
  const progress=await queue.getByRole('progressbar').evaluateAll(els=>els.map(e=>e.value));check(progress.includes(100),'FILE browser success reaches 100 only after server result');
  const countBefore=sql(`SELECT COUNT(*) n FROM dbo.Documents WHERE EntityId='${f.employeeId}' AND Title='browser-good.png'`)[0].n;
  await queue.getByRole('button',{name:'Upload / Retry failed files',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('[aria-label="Multiple file upload"]')?.textContent.includes('Uploading'));
  check(sql(`SELECT COUNT(*) n FROM dbo.Documents WHERE EntityId='${f.employeeId}' AND Title='browser-good.png'`)[0].n===countBefore,'FILE retry-failed does not duplicate a successful browser upload');
  await queue.getByRole('button',{name:'Clear queue',exact:true}).click();
  let releaseUpload,enteredUpload;const heldUpload=new Promise(r=>releaseUpload=r),entered=new Promise(r=>enteredUpload=r);
  const holdRoute=async route=>{enteredUpload();await heldUpload;await route.abort('aborted').catch(()=>{});};
  await page.route('**/api/documents/batch?**',holdRoute);
  await queue.locator('input[type="file"]').setInputFiles({name:'cancel-browser.png',mimeType:'image/png',buffer:png});await queue.getByRole('button',{name:'Upload / Retry failed files',exact:true}).click();await entered;
  await page.locator('.app-breadcrumbs button').click();await page.getByRole('alertdialog').waitFor();await page.getByRole('alertdialog').getByRole('button',{name:'Cancel',exact:true}).click();
  check(page.url().includes('/1003/'),'FILE running upload keeps selected owner when navigation is cancelled');
  await queue.getByRole('button',{name:'Cancel upload',exact:true}).click();releaseUpload();await page.waitForFunction(()=>document.querySelector('[aria-label="Multiple file upload"]')?.textContent.includes('Failed'));
  check(await queue.getByRole('button',{name:'Upload / Retry failed files',exact:true}).isEnabled(),'FILE cancelled browser upload remains retryable');
  await page.unroute('**/api/documents/batch?**',holdRoute);await queue.getByRole('button',{name:'Clear queue',exact:true}).click();

  // Forget/reset pages, negative links and account isolation run in a separate signed-out browser context.
  const anonymous=await browser.newContext({viewport:{width:768,height:900}}),recovery=await anonymous.newPage();
  await recovery.goto(app+`/app/employee/t/1000/1002/r/${f.employeeId}`);await recovery.getByRole('button',{name:'Forgot password?',exact:true}).click();
  await recovery.locator('input[name="identifier"]').fill('NO-SUCH-CLOSURE-USER');await recovery.getByRole('button',{name:'Send reset instructions',exact:true}).click();
  await recovery.getByRole('status').filter({hasText:'If this account is eligible'}).waitFor();check(true,'AUTH browser recovery has generic acknowledgement');
  await recovery.getByRole('button',{name:'Back to login',exact:true}).click();await recovery.locator('input[name="userCode"]').fill(f.otherCode);await recovery.locator('input[name="password"]').fill(f.password);await recovery.locator('input[name="rememberMe"]').check();
  await recovery.getByRole('button',{name:'Sign in',exact:true}).click();await recovery.locator('.topbar-actions .app-navbar-language').waitFor();
  await recovery.waitForURL(new RegExp('/r/'+f.employeeId+'$'));check(true,'AUTH forgot-password return retains protected destination');
  const authCookie=(await anonymous.cookies()).find(c=>c.name==='PTS.Office.Employee.Session');check(authCookie&&authCookie.expires>Date.now()/1000,'AUTH Remember Me creates a persistent browser cookie');
  check(!await recovery.locator('.app-record-locations').getByRole('button',{name:new RegExp('#'+f.otherEmployeeId+'$')}).count(),'NAV second account does not inherit first account open records');
  const badToken='A'.repeat(43);await recovery.goto(app+'/reset-password#'+badToken);await recovery.locator('input[name="password"]').fill(f.password);await recovery.locator('input[name="confirmation"]').fill(f.password);await recovery.getByRole('button',{name:'Set password',exact:true}).click();
  await recovery.getByRole('alert').filter({hasText:'invalid, expired, or already used'}).waitFor();check(!recovery.url().includes('#'),'AUTH invalid reset link is localized and stripped from browser address');
  await anonymous.close();

  const tokenResponse=await page.request.get(app+'/api/auth/antiforgery');const csrf=(await tokenResponse.json()).token;
  await page.request.post(app+'/api/auth/logout',{data:{},headers:{'X-CSRF-Token':csrf}});await page.reload();await page.locator('input[name="userCode"]').waitFor();
  check(!await page.locator('.topbar').count(),'AUTH explicit logout removes protected shell on refresh');
  await signIn(page,'/app',f.otherCode,f.password);
  check(!await page.locator('.app-record-locations').getByRole('button',{name:new RegExp('#'+f.employeeId+'$')}).count(),'NAV same-browser account change does not restore another user manifest');
  await page.evaluate(()=>{for(const key of Object.keys(localStorage).filter(k=>k.startsWith('pts.navigation.v1:')))localStorage.setItem(key,'{broken');});await page.reload();await page.locator('.topbar-actions .app-navbar-language').waitFor();
  check(true,'NAV corrupted account navigation storage falls back without a crash');
  sql(`UPDATE dbo.UserSessions SET RevokedUtc=SYSUTCDATETIME() WHERE UserId=${f.otherId} AND RevokedUtc IS NULL; SELECT 1 n;`);
  await page.reload();await page.locator('input[name="userCode"]').waitFor();check(!await page.locator('.topbar').count(),'AUTH server revocation removes private browser state before protected render');
  check(errors.length===0,'NAV browser has no unhandled application errors');
  await context.close();
 }finally{await browser.close();}
}
run().catch(error=>{fs.writeFileSync(path.join(out,'selected-http-browser-results.json'),JSON.stringify({checks,passed:checks.length,failure:error.stack},null,2));console.error(error.stack);process.exitCode=1;});
