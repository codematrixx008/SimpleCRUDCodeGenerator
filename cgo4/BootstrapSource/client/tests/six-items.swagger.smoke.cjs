const {seal}=require('./credential-envelope.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const{chromium}=require('playwright');
const f=JSON.parse(fs.readFileSync(process.env.PTS_TEST_FIXTURE,'utf8')),out=path.dirname(process.env.PTS_TEST_FIXTURE),api=process.env.PTS_TEST_API_URL||'http://127.0.0.1:5089';const checks=[];
function check(ok,name){assert.ok(ok,name);checks.push({name,status:'Pass'});console.log('PASS:',name);}
async function run(){const executablePath=process.env.PTS_TEST_BROWSER_EXECUTABLE||chromium.executablePath();const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote'],env:{...process.env,LD_LIBRARY_PATH:path.dirname(executablePath)+':'+(process.env.LD_LIBRARY_PATH||'')}});
try{const context=await browser.newContext(),page=await context.newPage();context.setDefaultTimeout(20000);const network=[];page.on('request',r=>network.push(r.url()));await page.goto(api+'/swagger/index.html');await page.locator('.swagger-ui .opblock').first().waitFor();check(true,'SWAGGER real documentation UI loads its current document');
 async function execute(id,url,method,body,params={}){
  const block=page.locator(`.opblock[id$="-${id}"]`);assert.equal(await block.count(),1,id);
  if(!((await block.getAttribute('class')).includes('is-open')))await block.locator('.opblock-summary').click();
  const trying=block.getByRole('button',{name:'Try it out',exact:true});if(await trying.count())await trying.click();
  if(body!==undefined)await block.locator('textarea.body-param__text').fill(JSON.stringify(body));
  for(const [key,value]of Object.entries(params)){const row=block.locator('tr[data-param-name="'+key+'"]');await row.locator('input').fill(String(value));}
  const response=page.waitForResponse(r=>r.url().startsWith(api+url)&&r.request().method()===method);
  await block.getByRole('button',{name:'Execute',exact:true}).click();return await response;
 }
 const challenge=await execute('Auth_CredentialChallenge_POST','/api/auth/credential-challenge','POST',{operation:'login'});check(challenge.status()===200,'SWAGGER credential challenge');
 const login=await execute('Auth_Login_POST','/api/auth/login','POST',seal(await challenge.json(),'login',{userCode:f.userCode,password:f.password,rememberMe:false}));check(login.status()===200,'SWAGGER UI signs in using browser HttpOnly cookie and fresh CSRF');
 // Hide request credentials before any review screenshot.
 await page.locator('[id$="-Auth_Login_POST"] .opblock-summary').click();
 const me=await execute('Auth_Me_GET','/api/auth/me','GET');check(me.status()===200&&(await me.json()).userId===f.userId,'SWAGGER UI sends its browser-managed cookie to protected GET');
 const status=await execute('AuthSession_Status_GET','/api/auth/session/status','GET');check(status.status()===200,'SWAGGER new observation endpoint is executable');
 const extend=await execute('AuthSession_Extend_POST','/api/auth/session/extend','POST');check(extend.status()===200,'SWAGGER protected POST obtains identity-bound CSRF after login');
 const direct=await page.evaluate(async()=>{const r=await fetch('../api/auth/session/extend',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});return r.status;});check(direct===400,'SWAGGER origin cannot bypass missing CSRF verification');
 const denial=await execute('Documents_OwnerAccess_GET','/api/documents/owner-access','GET',undefined,{entityTypeId:f.entityTypeId,entityId:f.otherEmployeeId});check(denial.status()===403,'SWAGGER owner gate rejects foreign Employee scope');
 const settings=await page.evaluate(()=>window.ui.getConfigs());check(settings.persistAuthorization===false&&settings.validatorUrl===null,'SWAGGER does not persist authorization or send specs to an external validator');
 const external=await page.evaluate(async()=>await window.ptsDocumentationIntercept({url:'https://example.invalid/api/write',method:'POST',headers:{Authorization:'synthetic','X-CSRF-Token':'synthetic'}}));check(external.credentials==='omit'&&!Object.keys(external.headers).length,'SWAGGER interceptor never forwards credentials/CSRF to an external origin');
 const logout=await execute('Auth_Logout_POST','/api/auth/logout','POST');check(logout.status()===204,'SWAGGER logout uses a fresh token and clears session');const unauth=await execute('Auth_Me_GET','/api/auth/me','GET');check(unauth.status()===401,'SWAGGER protected operations fail after logout');
 check(!network.some(url=>/validator\.swagger|online\.swagger/.test(url)),'SWAGGER no external validation/upload request occurs');
 await page.screenshot({path:path.join(out,'swagger-after-logout.png')});await context.close();
}finally{await browser.close();fs.writeFileSync(path.join(out,'six-swagger-results.json'),JSON.stringify({checks,passed:checks.length},null,2));}}
run().catch(error=>{console.error(error);process.exitCode=1;});
