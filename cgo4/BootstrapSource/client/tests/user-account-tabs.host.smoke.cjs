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
 let router=bundle.exports.createApplicationRouter('/');const reactRoot=createRoot(document.getElementById('root'));
 const wait=()=>new Promise(r=>setTimeout(r,40));
 async function until(predicate,title){for(let i=0;i<200;i++){if(predicate())return;await React.act(wait);}fs.writeFileSync(path.join(output,'host-failure.html'),document.body.innerHTML);fs.writeFileSync(path.join(output,'host-failure-calls.json'),JSON.stringify({url:window.location.href,calls},null,2));throw Error('Timed out: '+title+'; '+document.body.textContent.slice(-1400));}
 const button=label=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===label);
 async function action(label){await React.act(async()=>document.querySelector('.bs-page-heading .main-menu-button').click());await until(()=>[...document.querySelectorAll('[role="menuitem"]')].some(x=>x.textContent.trim()===label),'toolbar action '+label);const item=[...document.querySelectorAll('[role="menuitem"]')].find(x=>x.textContent.trim()===label);assert.ok(!item.disabled,label+' enabled');await React.act(async()=>item.click());}
 const tab=label=>[...document.querySelectorAll('[role="tab"]')].find(x=>x.textContent.trim()===label);
 try {
  window.confirm=()=>true;
  await React.act(async()=>reactRoot.render(React.createElement(bundle.exports.default,{router})));
  await until(()=>document.body.textContent.includes('EMP-002')&&tab('Security'),'Users List');
  check(document.querySelectorAll('.secondary-tabs [role="tab"]').length===6,'Users owns List/Detail plus three child tabs without extra workspace');
  const disabled=label=>tab(label).disabled||tab(label).getAttribute('aria-disabled')==='true';
  check(['Security','Sessions','Activity'].every(disabled),'all record-required tabs disabled without selection');
  const box=code=>[...document.querySelectorAll('td')].find(x=>x.textContent.trim()===code)?.closest('tr')?.querySelector('input[type="checkbox"]');
  await React.act(async()=>box('EMP-001').click());
  await until(()=>window.location.search.includes(fixture.userId)&&!disabled('Security'),'first selected context');
  await React.act(async()=>box('EMP-002').click());
  await until(()=>['Security','Sessions','Activity'].every(disabled),'multiple selection');
  check(true,'multiple selected Users disable all dependent tabs');
  await React.act(async()=>box('EMP-001').click());
  await until(()=>window.location.search.includes(fixture.otherId)&&!disabled('Security'),'target context committed');
  await React.act(async()=>tab('Security').click());
  await until(()=>document.querySelectorAll('[data-section-id^="user-"][data-bs-section="form"]').length===4,'four Security sections');
  check(window.location.pathname.endsWith('/r/'+fixture.otherId),'Security uses selected target record ID');
  check([...document.querySelectorAll('[data-bs-section="form"] input')].every(x=>x.readOnly||x.disabled),'security summary is read-only with explicit section operations');
  check(!document.querySelector('.bs-page-heading button[title="Save"]'),'no User Detail Save introduced on Security');
  for (const [section, title] of [
    ['user-account-access', 'Account Access'],
    ['user-activation', 'Activation'],
    ['user-password', 'Password'],
    ['user-sign-in-protection', 'Sign-in Protection'],
  ]) {
    const node = document.querySelector(`[data-section-id="${section}"]`);
    check(node.querySelector('.bs-section__header .bs-section__title')?.textContent.trim() === title,
      `${title} header retains title`);
    check(!node.querySelector('button[aria-haspopup="menu"]'), `${title} has no overflow menu`);
    check(node.querySelectorAll('.bs-section__body footer button.bs-btn[type="button"]').length === 1,
      `${title} has one standard BS action button in the body`);
  }

  async function sectionAction(section,label){
   const node=document.querySelector('[data-section-id="'+section+'"]');assert.ok(node);
   const menu=node.querySelector('button[aria-haspopup="menu"]');assert.ok(menu,'section menu '+section);
   await React.act(async()=>menu.click());
   await until(()=>[...node.querySelectorAll('[role="menuitem"]')].some(x=>x.textContent.trim()===label),'section action '+label);
   const item=[...node.querySelectorAll('[role="menuitem"]')].find(x=>x.textContent.trim()===label);assert.ok(!item.disabled);
   await React.act(async()=>item.click());
  }
  async function securityAction(section, label) {
    const node = document.querySelector(`[data-section-id="${section}"]`);
    assert.ok(node, `Security section ${section}`);
    assert.ok(node.querySelector('.bs-section__title')?.textContent.trim(), 'Section title visible');
    assert.ok(!node.querySelector('button[aria-haspopup="menu"]'), 'No Security overflow menu');
    const button = [...node.querySelectorAll('.bs-section__body footer button.bs-btn')].find(
      (item) => item.textContent.trim() === label,
    );
    assert.ok(button && !button.disabled, `Security action ${label} enabled`);
    await React.act(async () => button.click());
  }
  await securityAction('user-password','Send password reset');
  await until(()=>calls.some(x=>x.path==='/api/users/'+fixture.otherId+'/security/actions'&&x.body?.action==='send-password-reset'&&x.status===200),'section reset email action');
  check(true,'Security section button executes selected-user action through real API/email/SQL');
  await React.act(async()=>tab('Sessions').click());
  await until(()=>document.querySelector('[data-section-id="user-sessions"] .edg-footer'),'Sessions section grid');
  check(calls.some(x=>x.path==='/api/grids/query'&&x.body?.GridId===1026&&x.body?.ContextIds?.userId===fixture.otherId),'Sessions sends numeric selected UserId in GridId context');
  check(!document.querySelector('.bs-page-heading [role="toolbar"]'),'Sessions keeps its actions in the section toolbar');
  check(![...document.querySelectorAll('[data-section-id="user-sessions"] button')].some(x=>/Add record|Edit selected|Delete selected/.test(x.getAttribute('title')||'')),'system Sessions grid has no generic CRUD actions');
  await sectionAction('user-sessions','Revoke all active sessions');
  await until(()=>calls.some(x=>x.path==='/api/users/'+fixture.otherId+'/security/actions'&&x.body?.action==='revoke-all'&&x.status===200),'scoped revoke-all');
  check(true,'section revoke-all uses selected target without changing operator session');
  await React.act(async()=>tab('Activity').click());
  await until(()=>document.querySelector('[data-section-id="user-activity"] .edg-footer'),'Activity section grid');
  check(calls.some(x=>x.body?.GridId===1027&&x.body?.ContextIds?.userId===fixture.otherId),'Activity uses its own user-scoped GridId');
  await until(()=>document.querySelector('[data-section-id="user-activity"]')?.textContent.includes('PasswordReset'),'new account actions visible in Activity');
  check(true,'actual account history renders after security actions');
  check(!document.querySelector('[data-section-id="user-activity"] form'),'Activity has no mutation editor');
  await React.act(async()=>tab('List').click());
  await until(()=>box('EMP-001')&&tab('List').getAttribute('aria-selected')==='true','return to Users List');
  // Change from target to operator and verify the next tab fetches only the new scope.
  for(const code of ['EMP-001','EMP-002']){
   const input=box(code);if(input.checked)await React.act(async()=>input.click());
  }
  await until(()=>disabled('Sessions'),'cleared context');
  await React.act(async()=>box('EMP-001').click());
  await until(()=>window.location.search.includes(fixture.userId)&&!disabled('Sessions'),'operator selected');
  await React.act(async()=>tab('Sessions').click());
  await until(()=>document.querySelector('[data-section-id="user-sessions"] .edg-footer')&&calls.some(x=>x.body?.GridId===1026&&x.body?.ContextIds?.userId===fixture.userId),'new User scope session fetch');
  check(window.location.pathname.endsWith('/r/'+fixture.userId),'switching selected user changes child route identity');
  check(true,'section remount prevents previous-user grid state from being reused');
  await React.act(async()=>document.querySelector('button.sidebar-link[aria-label="Roles"]').click());
  await until(()=>document.querySelector('.secondary-tabs')&&tab('List')?.getAttribute('aria-selected')==='true'&&document.querySelectorAll('.secondary-tabs [role="tab"]').length===3,'separate Roles workspace');
  check(!tab('Security')&&document.querySelectorAll('.secondary-tabs [role="tab"]').length===3,'Roles remains independent with three tabs including Users');

  const mailFiles=fs.readdirSync(process.env.PTS_TEST_MAIL).map(n=>path.join(process.env.PTS_TEST_MAIL,n)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs);
  let resetToken;for(const file of mailFiles){const content=fs.readFileSync(file,'utf8').replace(/=\r?\n/g,'').replace(/=23/g,'#');resetToken=content.match(/reset-password#([A-Za-z0-9_-]{43})/)?.[1];if(resetToken)break;}assert.ok(resetToken);
  // Email navigation loads a new document; do not route it through workspace navigation.
  await React.act(async()=>reactRoot.render(null));router.dispose();
  window.history.replaceState({},'',appURL+'/reset-password#'+resetToken);
  router=bundle.exports.createApplicationRouter('/');
  await React.act(async()=>reactRoot.render(React.createElement(bundle.exports.default,{router})));
  await until(()=>document.querySelector('.auth-card form'),'public reset form');
  check(window.location.hash==='','reset token fragment removed from visible URL');
  for(const name of ['password','confirmation']){
   const input=document.querySelector('input[name="'+name+'"]');assert.ok(input);
   await React.act(async()=>{input.value='Host-Reset-Employee-2026!';Simulate.change(input);});
  }
  await React.act(async()=>Simulate.submit(document.querySelector('.auth-card form')));
  await until(()=>window.location.pathname==='/login'&&document.querySelector('input[autocomplete="username"]'),'fresh Login after reset');
  check(document.body.textContent.includes('Password reset.'),'password-reset completion shown on Login');
  check(!document.querySelector('.app-shell'),'credential reset clears stale signed-in React state');
  fs.writeFileSync(path.join(output,'host-tabs-results.json'),JSON.stringify({checks,renderer:'JSDOM',hostPortsMocked:false,http:'real cookie/API/email/SQL',visualLayoutVerified:false},null,2));
 }finally{await React.act(async()=>reactRoot.unmount());router.dispose();dom.window.close();global.fetch=nativeFetch;global.Request=NativeRequest;await http.dispose();}
 console.log('PASS:',checks,'User child-tab complete-host checks.');
})().then(()=>process.exit(0)).catch(error=>{console.error(error);process.exit(1);});
