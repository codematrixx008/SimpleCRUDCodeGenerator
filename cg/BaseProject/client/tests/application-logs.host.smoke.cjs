const {securePost}=require('./credential-envelope.cjs');
// Opt-in signed-in host integration: real router, providers, workspace, controls and HTTP/SQL.
// JSDOM verifies behavior, not CSS layout or browser rendering.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const {build}=require('esbuild');
const {request}=require('playwright');
const fixturePath=process.env.PTS_TEST_FIXTURE;
if(!fixturePath)throw Error('PTS_TEST_FIXTURE is required; use a disposable seeded database.');
const output=path.dirname(fixturePath), fixture=JSON.parse(fs.readFileSync(fixturePath));
const apiURL=process.env.PTS_TEST_API_URL||'http://127.0.0.1:5089';
const appURL=process.env.PTS_TEST_APP_URL||'http://127.0.0.1:5173';
let checks=0;
function check(value,title){assert.ok(value,title);checks++;console.log('PASS:',title);}
(async()=>{
 const http=await request.newContext({baseURL:apiURL});
 const csrf=(await(await http.get('/api/auth/antiforgery')).json()).token;
 const login=await securePost(http,'/api/auth/login',{headers:{'X-CSRF-Token':csrf},data:{userCode:'EMP-001',password:'Demo-Employee-2026!'}});
 assert.equal(login.status(),200,await login.text());
 const cookieJar=new Map((await http.storageState()).cookies.map(c=>[c.name,c.value]));
 const dom=new JSDOM('<div id="root"></div>',{url:appURL+'/app/application-logs',pretendToBeVisual:true});
 for(const name of ['window','document','HTMLElement','HTMLInputElement','HTMLSelectElement','Element','Node','Event','CustomEvent','MouseEvent','KeyboardEvent','MutationObserver','localStorage','sessionStorage','getComputedStyle','XMLHttpRequest'])global[name]=dom.window[name];
 Object.defineProperty(global,'navigator',{value:dom.window.navigator,configurable:true});
 global.requestAnimationFrame=dom.window.requestAnimationFrame.bind(dom.window);global.cancelAnimationFrame=dom.window.cancelAnimationFrame.bind(dom.window);
 window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
 Element.prototype.scrollIntoView=function(){};Element.prototype.scrollTo=function(){};
 // JSDOM has no layout. Supply only an anchor rectangle so existing popup dismissal can run.
 const clientRects=Element.prototype.getClientRects, boundingRect=Element.prototype.getBoundingClientRect;
 Element.prototype.getClientRects=function(){return this.classList?.contains('top-action')?[this.getBoundingClientRect()]:clientRects.call(this);};
 Element.prototype.getBoundingClientRect=function(){return this.classList?.contains('top-action')?{x:10,y:10,top:10,left:10,right:42,bottom:42,width:32,height:32,toJSON(){return {};}}:boundingRect.call(this);};
 global.ResizeObserver=window.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
 const nativeFetch=global.fetch,NativeRequest=global.Request,calls=[];
 global.Request=class extends NativeRequest{constructor(input,init){super(typeof input==='string'?new URL(input,appURL):input,init);}};
 global.fetch=window.fetch=async(input,init={})=>{
  const source=input instanceof NativeRequest?input:undefined;
  const url=new URL(source?.url??String(input),appURL);
  init={...(source?{method:source.method,headers:source.headers,signal:source.signal,...(source.method!=='GET'&&source.method!=='HEAD'?{body:await source.clone().text()}:{} )}:{}),...init};
  const headers=new Headers(init.headers);headers.set('Cookie',[...cookieJar].map(([k,v])=>k+'='+v).join('; '));
  const response=await nativeFetch(apiURL+url.pathname+url.search,{...init,headers});
  for(const raw of response.headers.getSetCookie()){const pair=raw.split(';')[0],i=pair.indexOf('=');cookieJar.set(pair.slice(0,i),pair.slice(i+1));}
  calls.push({path:url.pathname,status:response.status,body:init.body&&typeof init.body==='string'?JSON.parse(init.body):undefined});
  return response;
 };
 const React=require('react');const {createRoot}=require('react-dom/client');const {Simulate}=require('react-dom/test-utils');
 global.IS_REACT_ACT_ENVIRONMENT=true;
 const root=path.resolve(__dirname,'..');
 const compiled=(await build({absWorkingDir:root,entryPoints:['src/App.tsx'],bundle:true,platform:'node',format:'cjs',write:false,jsx:'automatic',loader:{'.css':'empty'},define:{'import.meta.env':JSON.stringify({BASE_URL:'/',DEV:false})},external:['react','react-dom','react-dom/client','react-dom/test-utils','react/jsx-runtime'],plugins:[{name:'vite-eager-json-catalogs',setup(builder){builder.onLoad({filter:/app\/i18n\/i18n\.ts$/},args=>{const directory=path.dirname(args.path),catalogs={};for(const language of fs.readdirSync(path.join(directory,'locales')))for(const file of fs.readdirSync(path.join(directory,'locales',language)))if(file.endsWith('.json'))catalogs['./locales/'+language+'/'+file]=JSON.parse(fs.readFileSync(path.join(directory,'locales',language,file),'utf8'));return {loader:'ts',resolveDir:directory,contents:fs.readFileSync(args.path,'utf8').replace(/import\.meta\.glob<Record<string, string>>\([^;]+\)/,JSON.stringify(catalogs))};});}}]})).outputFiles[0].text;
 const bundle={exports:{}};new Function('module','exports','require',compiled)(bundle,bundle.exports,require);
 const router=bundle.exports.createApplicationRouter('/');const reactRoot=createRoot(document.getElementById('root'));
 const wait=()=>new Promise(r=>setTimeout(r,40));
 async function until(predicate,title){for(let i=0;i<200;i++){if(predicate())return;await React.act(wait);}fs.writeFileSync(path.join(output,'host-failure.html'),document.body.innerHTML);throw Error('Timed out: '+title+'; '+document.body.textContent.slice(-1400));}
 const button=label=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===label||x.getAttribute('aria-label')===label||x.title===label);
 const tab=label=>[...document.querySelectorAll('[role="tab"]')].find(x=>x.textContent.trim()===label||x.getAttribute('aria-label')===label||x.title===label);
 try {
  await React.act(async()=>reactRoot.render(React.createElement(bundle.exports.default,{router})));
  await until(()=>document.querySelector('.edg-schema-link'),'signed-in log list');
  check(calls.some(x=>x.path==='/api/auth/me'&&x.status===200),'real signed-in host restores the cookie account');
  check([...document.querySelectorAll('a,button')].some(x=>x.textContent.trim()==='Application Logs'),'operator sidebar contains Application Logs');
  const searchAction=()=>document.querySelector('button[aria-label="Application Logs Search"],button[title="Application Logs Search"]')||button('Application Logs Search');
  await React.act(async()=>searchAction().click());
  await until(()=>document.getElementById('logs-module'),'custom search dialog');
  const moduleInput=document.getElementById('logs-module');
  await React.act(async()=>{moduleInput.value='ViewerFixture';Simulate.change(moduleInput);});
  // Separate commit ensures Apply reads the newly accepted control value.
  await React.act(async()=>button('Search').click());
  await until(()=>document.body.textContent.includes('of 41')&&document.querySelector('.edg-schema-link'),'filtered fixture first page');
  await React.act(async()=>document.querySelector('button[aria-label="Next page"]').click());
  await until(()=>[...document.querySelectorAll('.edg-schema-link')].some(x=>x.textContent.includes('literal exception')),'fixture second page');
  check(!document.querySelector('.application-logs img'),'saved HTML is escaped in the complete host');
  check(tab('Detail').getAttribute('aria-disabled')==='true'||tab('Detail').disabled,'Detail starts disabled without a saved row selection');
  const message=[...document.querySelectorAll('.edg-schema-link')].find(x=>x.textContent.includes('literal exception'));
  const row=message.closest('tr,[role="row"]');assert.ok(row,'saved row container');
  const checkbox=row.querySelector('input[type="checkbox"]');assert.ok(checkbox,'selection checkbox');
  await React.act(async()=>checkbox.click());
  await until(()=>!tab('Detail').disabled&&tab('Detail').getAttribute('aria-disabled')!=='true','Detail enabled for one checkbox selection');
  check(true,'checkbox selection reaches the real workspace Detail tab');
  const detailAction=()=>document.querySelector('button[aria-label="Detail"],button[title="Detail"]')||button('Detail');
  await until(()=>detailAction()&&!detailAction().disabled,'standard Detail action');
  await React.act(async()=>detailAction().click());
  await until(()=>button('Back to List')&&document.querySelector('input[name="source"]')?.value==='Fixture.Save','saved detail route');
  check(window.location.pathname.endsWith('/r/'+fixture.exceptionId),'Detail tab opens the exact selected saved ID');
  assert.deepEqual([...document.querySelectorAll('[data-section-id^="application-log-"]')].map(x=>x.getAttribute('data-section-id')),['application-log-information','application-log-api-request']);
  check(!tab('Overview')&&!tab('Exception & Context')&&!tab('Request Timeline'),'only the two required detail sections remain');
  check(!calls.some(x=>x.body?.GridId===1022),'detail does not request the timeline grid');
  await React.act(async()=>button('Back to List').click());
  await until(()=>document.querySelector('.edg-schema-link'),'Back to List');
  check(document.body.textContent.includes('Page 2 / 2'),'Back restores the applied filter and second grid page');
  const savedMessage=()=>[...document.querySelectorAll('.edg-schema-link')].find(x=>x.textContent.includes('literal exception'));
  await React.act(async()=>savedMessage().closest('tr,[role="row"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));
  await until(()=>button('Back to List')&&document.querySelector('input[name="source"]')?.value==='Fixture.Save','double-click detail');
  check(window.location.pathname.endsWith('/r/'+fixture.exceptionId),'real grid double-click opens the exact saved event');
  await React.act(async()=>button('Back to List').click());
  await until(()=>savedMessage(),'restored message link');
  await React.act(async()=>savedMessage().click());
  await until(()=>button('Back to List')&&document.querySelector('input[name="source"]')?.value==='Fixture.Save','message link detail');
  check(window.location.pathname.endsWith('/r/'+fixture.exceptionId),'message View link uses the real saved-ID route');
  await React.act(async()=>button('Back to List').click());
  await until(()=>savedMessage(),'restored log list');
  check(!tab('Repeated Errors'),'retired tab absent');
  check(!document.getElementById('logs-module'),'no inline filters');
  await React.act(async()=>searchAction().click());
  await until(()=>document.getElementById('logs-module')?.value==='ViewerFixture','restored custom search draft');
  await React.act(async()=>button('Cancel').click());
  // Use the actual guarded sign-out action, not a mocked auth port or synthetic expiry.
  await React.act(async()=>button('Sign out').click());
  await until(()=>window.location.pathname==='/login','signed-out route');
  check(!document.body.textContent.includes('literal exception')&&!document.querySelector('.application-logs'),'logout clears mounted diagnostic content');
  check(!Object.values({...localStorage}).some(x=>String(x).includes('literal exception')),'diagnostic rows are not written to localStorage');
  fs.writeFileSync(path.join(output,'host-results.json'),JSON.stringify({checks,renderer:'JSDOM',hostPortsMocked:false,http:'real cookie/API/SQL',visualLayoutVerified:false},null,2));
 }finally{await React.act(async()=>reactRoot.unmount());router.dispose();dom.window.close();global.fetch=nativeFetch;global.Request=NativeRequest;await http.dispose();}
 console.log('PASS:',checks,'complete-host checks.');
})().then(()=>process.exit(0)).catch(error=>{console.error(error);process.exit(1);});
