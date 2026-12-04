// Actual browser/cookie/CSRF/API/SQL verification; private credentials never enter evidence.
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const {chromium}=require('playwright');
assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL,'1');
const credential=JSON.parse(fs.readFileSync(process.env.PTS_PRIVATE_ADMIN,'utf8'));
const output=path.join(process.env.PTS_TEST_OUTPUT,'authenticated');fs.mkdirSync(output,{recursive:true});
const results=[],captures=[];const save=()=>fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({results,captures},null,2));
async function check(id,expected,work){try{const actual=await work();results.push({id,status:'Passed',expected,actual});}catch(error){results.push({id,status:'Failed',expected,actual:error.message});}save();console.log(id,results.at(-1).status);}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PTS_TEST_CHROMIUM,headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
 await check('AUTH01 / MR012','Fresh isolated ADMIN signs in through actual credential envelope and CSRF.',async()=>{await page.goto('http://127.0.0.1:5173/login');await page.locator('input[autocomplete="username"]').fill('ADMIN');await page.locator('input[autocomplete="current-password"]').fill(credential.password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.waitForURL(u=>!u.pathname.includes('login'),{timeout:25000});const r=await page.request.get('http://127.0.0.1:5173/api/auth/me');assert.equal(r.status(),200);assert.ok((await r.json()).roles.some(x=>x.roleCode==='ADMIN'));return 'HTTP200; actual ADMIN session and role.';});
 if(results[0].status!=='Passed')return;
 for(const module of ['departments','skills','countries','states','cities','employee','addresses','phone-numbers','users','roles','my-notifications','notification-management','application-logs']){
 await check('NAV '+module+' / MR009, MR023','Authenticated module shell renders without page exception or server error.',async()=>{const failed=[];const listener=r=>{if(r.status()>=500)failed.push(new URL(r.url()).pathname+':'+r.status());};page.on('response',listener);await page.goto('http://127.0.0.1:5173/app/'+module);await page.waitForTimeout(1800);page.off('response',listener);assert.ok(!page.url().includes('/login'));assert.deepEqual(failed,[]);assert.deepEqual(errors,[]);const file=String(captures.length+1).padStart(3,'0')+'_'+module+'.png';await page.screenshot({path:path.join(output,file),fullPage:true});captures.push({file,title:module,ids:['MR009','MR023'],description:'Actual authenticated module workspace at 1440px.',expected:'Module shell with real API responses.',observed:await page.title()});return 'Actual module shell; no 5xx/page exceptions. This is not full module acceptance.';});
 }
 await check('AUTH02 / MR012','Account DTO includes roles without credentials.',async()=>{const r=await page.request.get('http://127.0.0.1:5173/api/auth/me');assert.equal(r.status(),200);assert.doesNotMatch(await r.text(),/passwordHash|tokenHash|connectionString/i);return 'No credential fields.';});
 }finally{await browser.close();save();process.exitCode=results.some(r=>r.status==='Failed')?1:0;}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
