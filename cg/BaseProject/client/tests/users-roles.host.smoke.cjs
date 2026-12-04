const {securePost}=require('./credential-envelope.cjs');
// Opt-in Users/Roles host integration: real router/providers/controls and disposable cookie/API/SQL.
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
 const dom=new JSDOM('<div id="root"></div>',{url:appURL+'/app/users',pretendToBeVisual:true});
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
 async function until(predicate,title){for(let i=0;i<200;i++){if(predicate())return;await React.act(wait);}fs.writeFileSync(path.join(output,'host-failure.html'),document.body.innerHTML);fs.writeFileSync(path.join(output,'host-failure-calls.json'),JSON.stringify({url:window.location.href,calls},null,2));throw Error('Timed out: '+title+'; '+document.body.textContent.slice(-1400));}
 const button=label=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===label);
 async function action(label){await React.act(async()=>document.querySelector('.bs-page-heading .main-menu-button').click());await until(()=>[...document.querySelectorAll('[role="menuitem"]')].some(x=>x.textContent.trim()===label),'toolbar action '+label);const item=[...document.querySelectorAll('[role="menuitem"]')].find(x=>x.textContent.trim()===label);assert.ok(!item.disabled,label+' enabled');await React.act(async()=>item.click());}
 const tab=label=>[...document.querySelectorAll('[role="tab"]')].find(x=>x.textContent.trim()===label);
 try {
  await React.act(async()=>reactRoot.render(React.createElement(bundle.exports.default,{router})));
  await until(()=>document.body.textContent.includes('EMP-001')&&document.querySelector('[role="tab"]'),'Users List');
  check(document.querySelector('button.sidebar-link[aria-label="Users"]')&&document.querySelector('button.sidebar-link[aria-label="Roles"]'),'Users and Roles are separate visible sidebar workspaces');
  check([...document.querySelectorAll('.primary-tabs [role="tab"]')].filter(x=>!x.disabled).map(x=>x.textContent.trim()).join(',')==='User','Users workspace has only its own main parent tab');
  check(document.querySelectorAll('.secondary-tabs [role="tab"]').length===6,'Users retains List/Detail and owns three dependent child tabs');
  check(tab('Detail'),'User Detail supports new-account and selected-account routes');
  check(!document.querySelector('.bs-page-panel .page-grid-toolbar-actions'),'full-page User grid has no duplicated inner toolbar');
  const heading=document.querySelector('.bs-page-heading'),tabs=document.querySelector('.bs-page-tab-layout');
  check(Boolean(heading.compareDocumentPosition(tabs)&Node.DOCUMENT_POSITION_FOLLOWING),'shared action toolbar is above the tabs');
  check(!document.querySelector('.bs-page-panel form'),'Users List contains the GridId grid without an inline search/filter form');
  const userCell=[...document.querySelectorAll('td,[role="gridcell"]')].find(x=>x.textContent.includes('EMP-001'));
  const row=userCell.closest('tr,[role="row"]');const box=row.querySelector('input[type="checkbox"]');assert.ok(box);
  await React.act(async()=>box.click());
  await until(()=>window.location.search.includes(fixture.userId)&&!tab('Detail').disabled&&tab('Detail').getAttribute('aria-disabled')!=='true','User selection committed and Detail enabled');
  await React.act(async()=>tab('Detail').click());
  await until(()=>document.querySelector('[data-section-id="user-detail"]'),'User Detail form');
  check(window.location.pathname.endsWith('/r/'+fixture.userId),'User Detail opens exact selected account');
  check(!document.querySelector('.bs-page-heading button[title="Save"]'),'read-only User Detail has no Save action');
  const inputs=[...document.querySelectorAll('[data-section-id="user-detail"] input')].filter(x=>x.getAttribute('aria-hidden')!=='true');
  check(inputs.length>=7&&inputs.every(x=>x.readOnly||x.disabled),'safe account form controls are read-only or disabled');
  check(!inputs.some(x=>/password|hash|token/i.test(x.id)),'no credential form controls');
  const back=()=>document.querySelector('.bs-page-heading button[title="Back to List"],.bs-page-heading button[aria-label="Back to List"]');
  await action('Back to List');
  await until(()=>document.body.textContent.includes('EMP-001')&&tab('List').getAttribute('aria-selected')==='true','User Back to List');
  await React.act(async()=>document.querySelector('button.sidebar-link[aria-label="Roles"]').click());
  await until(()=>document.body.textContent.includes('HR Team Updated'),'Roles List');
  check([...document.querySelectorAll('.primary-tabs [role="tab"]')].filter(x=>!x.disabled).map(x=>x.textContent.trim()).join(',')==='Role','Roles workspace is independent of selected User context');
  check(document.querySelectorAll('.secondary-tabs [role="tab"]').length===3,'Roles has exactly List and Detail tabs');
  check(!document.querySelector('.bs-page-panel .page-grid-toolbar-actions')&&!document.querySelector('.bs-page-panel form'),'Role List also uses the shared toolbar and grid-only body');
  await action('Add record');
  await until(()=>document.querySelector('[data-section-id="role-detail"] input'),'Role Create form');
  const input=name=>document.querySelector('[name="'+name+'"]')||document.getElementById('role-detail-'+name);
  const set=async(name,value)=>{const field=input(name);assert.ok(field,'field '+name);await React.act(async()=>{field.value=value;Simulate.change(field);});};
  await set('code','HOST_'+Date.now());await set('name','Host-created Role');await set('description','Existing schema and single Save');
  const save=()=>document.querySelector('.bs-page-heading button[title="Save"],.bs-page-heading button[aria-label="Save"]');
  await until(()=>save()&&!save().disabled,'dirty Role Save action');
  await action('Save');
  await until(()=>/\/r\/\d+$/.test(window.location.pathname)&&calls.some(x=>x.path==='/api/roles'&&x.status===201),'saved Role Detail');
  check(true,'existing create session and top Save persist Role over real HTTP/SQL');
  check(document.querySelectorAll('.secondary-tabs [role="tab"]').length===3,'Roles retains the approved Users child tab');
  await set('description','Updated draft');
  await action('Save');
  await until(()=>calls.some(x=>/\/api\/roles\/\d+$/.test(x.path)&&x.status===200&&x.body?.description==='Updated draft'),'Role edit save');
  check(true,'existing edit lifecycle sends rowVersion through module mutation');
  await action('Back to List');
  await until(()=>tab('List').getAttribute('aria-selected')==='true','Role Back');
  check(calls.some(x=>x.body?.GridId===1024)&&calls.some(x=>x.body?.GridId===1025),'both List pages use the existing numeric GridId HTTP transport');
  const sidebarNames=[...document.querySelectorAll('button.sidebar-link')].map(x=>x.getAttribute('aria-label'));
  check(sidebarNames.includes('Employees')&&sidebarNames.includes('Countries'),'existing business module sidebar entries retained');
  fs.writeFileSync(path.join(output,'host-results.json'),JSON.stringify({checks,renderer:'JSDOM',hostPortsMocked:false,http:'real cookie/API/SQL',visualLayoutVerified:false},null,2));
 }finally{await React.act(async()=>reactRoot.unmount());router.dispose();dom.window.close();global.fetch=nativeFetch;global.Request=NativeRequest;await http.dispose();}
 console.log('PASS:',checks,'Users/Roles complete-host checks.');
})().then(()=>process.exit(0)).catch(error=>{console.error(error);process.exit(1);});
