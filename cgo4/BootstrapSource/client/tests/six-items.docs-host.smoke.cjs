const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
const out=path.dirname(process.env.PTS_TEST_FIXTURE),apiDirectory=path.resolve(__dirname,'../../server/ptsOffice.Api'),dotnet=process.env.PTS_TEST_DOTNET,checks=[];
function check(ok,name){assert.ok(ok,name);checks.push({name,status:'Pass'});console.log('PASS:',name);}
async function start(args,env,name,port){const file=fs.openSync(path.join(out,name+'.log'),'w');const child=spawn(dotnet,args,{cwd:apiDirectory,env:{...process.env,...env,ASPNETCORE_URLS:'http://127.0.0.1:'+port},stdio:['ignore',file,file]});fs.closeSync(file);const base='http://127.0.0.1:'+port;
for(let i=0;i<150;i++){if(child.exitCode!==null)throw Error('Documentation test host failed: '+name);try{await fetch(base+'/api/health');return{child,base};}catch{}await new Promise(r=>setTimeout(r,100));}child.kill();throw Error('Host readiness timed out: '+name);}
async function run(){
for(const [name,environment,enabled,port]of[['production-flag','Production','true',5091],['disabled-development','Development','false',5092]]){
 const{child,base}=await start(['bin/Debug/net8.0/ptsOffice.Api.dll'],{ASPNETCORE_ENVIRONMENT:environment,ApiDocumentation__Enabled:enabled,EmployeeFiles__Cleanup__Enabled:'false'},name,port);
 try{for(const route of ['/swagger/index.html','/swagger/v1/swagger.json','/swagger/session-interceptor.js','/swagger/swagger-ui-bundle.js'])check((await fetch(base+route)).status===404,`DOCS ${name} returns 404 for ${route}`);check((await fetch(base+'/api/employees/1')).status===401,`DOCS ${name} preserves API fallback authentication`);}finally{child.kill();await new Promise(r=>child.once('exit',r));}
}
const dll=path.resolve(__dirname,'../../server/tests/SixItems.Smoke/bin/Debug/net8.0/SixItems.Smoke.dll');const{child,base}=await start([dll,'--docs-host',apiDirectory],{ASPNETCORE_ENVIRONMENT:'Test',ApiDocumentation__Enabled:'true'},'path-base',5093);
let browser;try{const executablePath=process.env.PTS_TEST_BROWSER_EXECUTABLE||chromium.executablePath();browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote'],env:{...process.env,LD_LIBRARY_PATH:path.dirname(executablePath)+':'+(process.env.LD_LIBRARY_PATH||'')}});const page=await browser.newPage();await page.goto(base+'/office/swagger/index.html');await page.locator('.swagger-ui .opblock').first().waitFor();check(true,'DOCS Test environment UI and JSON work beneath /office PathBase');
const request=await page.evaluate(async()=>window.ptsDocumentationIntercept({url:location.origin+'/office/api/probe',method:'POST'}));check(request.credentials==='same-origin'&&request.headers['X-CSRF-Token']==='documentation-path-base-probe','DOCS interceptor resolves antiforgery beneath the actual PathBase');
const spec=await(await fetch(base+'/office/swagger/v1/swagger.json')).json();check(spec.servers.some(x=>x.url==='/office'),'DOCS specification advertises its actual PathBase');
}finally{if(browser)await browser.close();child.kill();await new Promise(r=>child.once('exit',r));}
fs.writeFileSync(path.join(out,'six-docs-host-results.json'),JSON.stringify({checks,passed:checks.length},null,2));}
run().catch(error=>{console.error(error);process.exitCode=1;});
