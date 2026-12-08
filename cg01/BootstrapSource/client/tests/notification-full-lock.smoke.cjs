// Current mandatory lock: two real Chromium contexts, persisted SQL and SignalR.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');const {randomUUID}=require('node:crypto');
const {chromium}=require('playwright');const {client,signIn}=require('./account-test.cjs');
(async()=>{
 assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL,'1');const out=path.join(process.env.PTS_TEST_OUTPUT,'full-lock');fs.mkdirSync(out,{recursive:true});const events=[];
 const check=(ok,name)=>{assert.ok(ok,name);events.push({name,status:'Passed'});fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(events,null,2));console.log('PASS '+name);};
 const account=client();const login=await account.login();assert.equal(login.status,200);
 const browser=await chromium.launch({executablePath:process.env.PTS_TEST_CHROMIUM,headless:true,args:['--no-sandbox']});const dir=fs.mkdtempSync(path.join(os.tmpdir(),'smartoffice-lock-'));const file=path.join(dir,'notice.json');
 try{
  const pages=[];for(let n=0;n<2;n++){const c=await browser.newContext({viewport:{width:n?390:1440,height:n?844:1000}});const page=await c.newPage();await signIn(page,'/app/departments');pages.push(page);}
  fs.writeFileSync(file,JSON.stringify({eventId:randomUUID(),userIds:[login.value.userId],template:'Acknowledgement',severity:'CriticalL3',lockMode:'ApplicationFullLock',expectedPolicyVersion:'workspace-l3-v1',subject:'Isolated mandatory action verification',customMessage:'Acknowledge this test notice to continue.'}),{mode:0o600});
  const id=JSON.parse(execFileSync(process.env.PTS_TEST_DOTNET,[process.env.PTS_TEST_NOTIFICATION_API_DLL,'--notification-publish',file],{encoding:'utf8',cwd:path.dirname(process.env.PTS_TEST_NOTIFICATION_API_DLL),env:process.env})).id;check(Boolean(id),'Canonical publisher persists strict mandatory test notice.');
  for(let n=0;n<2;n++){
   const page=pages[n];await page.getByRole('heading',{name:'Application locked',exact:true}).waitFor({timeout:20000});check(await page.getByRole('button',{name:/Postpone|Dismiss/}).count()===0,'Context '+(n+1)+' has no postpone/dismiss action.');await page.keyboard.press('Escape');check(await page.getByRole('heading',{name:'Application locked',exact:true}).isVisible(),'Context '+(n+1)+' Escape cannot bypass full lock.');await page.screenshot({path:path.join(out,String(n+1).padStart(3,'0')+'_mandatory-lock.png'),fullPage:true});
  }
  const denied=await account.request('/departments/1');check(denied.status===403&&denied.value.code==='NOTIFICATION_ACTION_REQUIRED','Server denies protected reads with mandatory-action code.');
  const restriction=await account.request('/notifications/restriction');assert.equal(restriction.status,200);assert.equal(restriction.value.item.id,String(id));
  const rejected=await account.request('/notifications/'+id+'/actions',{method:'POST',body:{action:'Postpone',operationId:randomUUID(),version:restriction.value.item.version,minutes:15}});check(rejected.status===422,'Server rejects postponement with valid current notice version.');
  await pages[0].getByRole('button',{name:'Acknowledge & unlock',exact:true}).click();
  for(let n=0;n<2;n++){await pages[n].getByRole('heading',{name:'Application locked',exact:true}).waitFor({state:'hidden',timeout:20000});check(await pages[n].locator('.topbar-actions .app-navbar-language').isVisible(),'Context '+(n+1)+' unlocks after persisted acknowledgement.');}
  await pages[0].screenshot({path:path.join(out,'003_unlocked.png'),fullPage:true});check((await account.request('/departments/1')).status===200,'Protected API access resumes after acknowledgement.');
  fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({ids:['MR019','MR023'],screenshots:[{file:'001_mandatory-lock.png',title:'Desktop mandatory lock',expected:'App blocked without defer controls.',observed:'Full lock remains after Escape.'},{file:'002_mandatory-lock.png',title:'Independent mobile context lock',expected:'Same account locked across contexts.',observed:'Full lock at 390px; no postpone/dismiss.'},{file:'003_unlocked.png',title:'Acknowledgement unlocks application',expected:'Both contexts regain access.',observed:'Both navigation bars and API access restored.'}]},null,2));
 }finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
