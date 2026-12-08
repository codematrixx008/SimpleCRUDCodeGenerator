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
  const targetClient=await request.newContext({baseURL:apiURL});
  const targetCsrf=(await(await targetClient.get('/api/auth/antiforgery')).json()).token;
  const targetLogin=await securePost(targetClient,'/api/auth/login',{headers:{'X-CSRF-Token':targetCsrf},data:{userCode:'EMP-002',password:'Demo-Employee-2026!'}});
  assert.equal(targetLogin.status(),200,await targetLogin.text());await targetClient.dispose();
  await React.act(async()=>reactRoot.render(React.createElement(bundle.exports.default,{router})));
  await until(()=>document.body.textContent.includes('EMP-002')&&tab('Roles'),'Users List');
  const disabled=label=>tab(label).disabled||tab(label).getAttribute('aria-disabled')==='true';
  check(document.querySelectorAll('.secondary-tabs [role="tab"]').length===6&&disabled('Roles'),'Roles is a dependent child of existing Users');
  const rowFor=text=>[...document.querySelectorAll('td')].find(x=>x.textContent.trim()===text)?.closest('tr');
  await React.act(async()=>rowFor('EMP-001').querySelector('input[type="checkbox"]').click());
  await until(()=>window.location.search.includes(fixture.userId)&&!disabled('Roles'),'first user selected');
  await React.act(async()=>rowFor('EMP-002').querySelector('input[type="checkbox"]').click());
  await until(()=>disabled('Roles'),'multiple Users');check(true,'multiple Users disable Roles child');
  await React.act(async()=>rowFor('EMP-001').querySelector('input[type="checkbox"]').click());
  await until(()=>window.location.search.includes(fixture.otherId)&&!disabled('Roles'),'selected target context');
  await React.act(async()=>tab('Roles').click());
  await until(()=>document.querySelector('[data-section-id="user-roles"] .edg-footer'),'assigned Roles section');
  check(calls.some(x=>x.body?.GridId===1028&&x.body?.ContextIds?.userId===fixture.otherId),'assigned Roles grid sends numeric selected UserId');
  check(!document.querySelector('.bs-page-heading [role="toolbar"]'),'link actions live inside section toolbar');
  async function sectionAction(section,label){const node=document.querySelector('[data-section-id="'+section+'"]');const menu=node.querySelector('button[aria-haspopup="menu"]');assert.ok(menu);await React.act(async()=>menu.click());await until(()=>[...node.querySelectorAll('[role="menuitem"]')].some(x=>x.textContent.trim()===label),'section action '+label);const item=[...node.querySelectorAll('[role="menuitem"]')].find(x=>x.textContent.trim()===label);assert.ok(!item.disabled,label+' enabled');await React.act(async()=>item.click());}
  const form=()=>document.querySelector('form[aria-label="Assign Role"]');
  async function choose(label){const input=form().querySelector('.bs-entity-lookup input');assert.ok(input);await React.act(async()=>{Simulate.focus(input);input.value='UI';Simulate.change(input);});await until(()=>[...document.querySelectorAll('.bs-option-table tbody tr')].some(x=>x.textContent.includes(label)),'server lookup '+label);const option=[...document.querySelectorAll('.bs-option-table tbody tr')].find(x=>x.textContent.includes(label));await React.act(async()=>option.click());await until(()=>form().querySelector('.bs-entity-lookup input').value===label,'selected Role label');}
  await sectionAction('user-roles','Assign Role');await until(()=>form(),'inline assignment editor');
  const before=calls.filter(x=>x.path==='/api/users/'+fixture.otherId+'/roles').length;
  await React.act(async()=>Simulate.submit(form()));
  check(form()&&calls.filter(x=>x.path==='/api/users/'+fixture.otherId+'/roles').length===before,'schema validation blocks empty Role before API');
  await choose('UI Role Alpha');
  check(calls.some(x=>x.body?.GridId===1025&&x.body?.Search==='UI'),'lookup uses existing server Role GridId');
  check(![...document.querySelectorAll('.bs-option-table tbody tr')].some(x=>x.textContent.includes('UI Role Inactive')),'lookup excludes inactive Role');
  await React.act(async()=>Simulate.submit(form()));
  await until(()=>!form()&&document.querySelector('[data-section-id="user-roles"]').textContent.includes('UI Role Alpha'),'assigned Alpha refresh');
  check(calls.some(x=>x.path==='/api/users/'+fixture.otherId+'/roles'&&x.body?.roleId===fixture.alphaId&&x.status===201),'inline Save assigns selected Role through actual API/SQL');
  await sectionAction('user-roles','Assign Role');await choose('UI Role Alpha');await React.act(async()=>Simulate.submit(form()));
  await until(()=>form()?.textContent.includes('already assigned'),'duplicate retained draft');
  check(form().querySelector('.bs-entity-lookup input').value==='UI Role Alpha','duplicate error preserves Role draft');
  await React.act(async()=>[...form().querySelectorAll('button')].find(x=>x.textContent.trim()==='Cancel').click());await until(()=>!form(),'cancel duplicate editor');
  await sectionAction('user-roles','Assign Role');await choose('UI Role Beta');
  await React.act(async()=>tab('Activity').click());await until(()=>document.querySelector('[role="alertdialog"]'),'dirty-navigation prompt');
  check(true,'assignment editor uses existing unsaved-navigation guard');
  await React.act(async()=>[...document.querySelectorAll('[role="alertdialog"] button')].find(x=>x.textContent==='Cancel').click());
  await until(()=>!document.querySelector('[role="alertdialog"]')&&form(),'cancel navigation retains draft');
  check(form().querySelector('.bs-entity-lookup input').value==='UI Role Beta','cancelling navigation retains selected Role');
  await React.act(async()=>Simulate.submit(form()));await until(()=>!form()&&document.querySelector('[data-section-id="user-roles"]').textContent.includes('UI Role Beta'),'assigned Beta');
  check(document.querySelector('[data-section-id="user-roles"]').textContent.includes('UI Role Alpha'),'one User displays multiple assigned Roles');
  await React.act(async()=>document.querySelector('button.sidebar-link[aria-label="Roles"]').click());
  await until(()=>tab('Users')&&rowFor('UI Role Alpha'),'Roles List');
  check(disabled('Users')&&document.querySelectorAll('.secondary-tabs [role="tab"]').length===3,'reverse Users child requires selected Role');
  await action('Add record');await until(()=>document.querySelector('[data-section-id="role-detail"] input'),'blank Role Create');
  check(disabled('Users'),'blank Role Create does not enable reverse Users');
  await React.act(async()=>tab('List').click());await until(()=>rowFor('UI Role Alpha'),'Role List again');
  await React.act(async()=>rowFor('UI Role Alpha').querySelector('input[type="checkbox"]').click());
  await until(()=>window.location.search.includes(fixture.alphaId)&&!disabled('Users'),'Role context committed');
  await React.act(async()=>tab('Users').click());
  await until(()=>document.querySelector('[data-section-id="role-users"]')?.textContent.includes('EMP-002'),'reverse assignment shown');
  check(calls.some(x=>x.body?.GridId===1029&&x.body?.ContextIds?.roleId===fixture.alphaId),'reverse list sends selected RoleId to shared GridId');
  check(!document.querySelector('[data-section-id="role-users"] form'),'reverse list has no assignment editor');
  await React.act(async()=>tab('Detail').click());await until(()=>document.querySelector('[data-section-id="role-detail"] input'),'existing Role Detail');
  const roleName=document.querySelector('[name="name"]')||document.getElementById('role-detail-name');
  await React.act(async()=>{roleName.value='UI Role Alpha Renamed';Simulate.change(roleName);});
  await action('Save');await until(()=>calls.some(x=>x.path==='/api/roles/'+fixture.alphaId&&x.body?.name==='UI Role Alpha Renamed'&&x.status===200),'Role rename persisted');

  await React.act(async()=>router.navigate('/app/users/t/2100/2106/r/'+fixture.otherId));
  await until(()=>document.querySelector('[data-section-id="user-roles"]')?.textContent.includes('UI Role Alpha'),'return to selected User Roles');
  await until(()=>document.querySelector('[data-section-id="user-roles"]').textContent.includes('UI Role Alpha Renamed'),'renamed Role in assignment view');
  check(true,'Role master edit invalidates cached assignment grids');
  const alphaRow=[...document.querySelectorAll('[data-section-id="user-roles"] td')].find(x=>x.textContent.trim()==='UI Role Alpha').closest('tr');
  await React.act(async()=>alphaRow.querySelector('input[type="checkbox"]').click());
  await sectionAction('user-roles','Remove selected assignments');
  await until(()=>!document.querySelector('[data-section-id="user-roles"]').textContent.includes('UI Role Alpha'),'remove refresh');
  check(document.querySelector('[data-section-id="user-roles"]').textContent.includes('UI Role Beta'),'remove only unlinks selected mapping');
  await React.act(async()=>router.navigate('/app/roles/t/2200/2203/r/'+fixture.alphaId));
  await until(()=>document.querySelector('[data-section-id="role-users"] .edg-footer')?.textContent.includes('0 total'),'empty reverse after remove');
  check(!document.querySelector('[data-section-id="role-users"]').textContent.includes('EMP-002'),'reverse list reflects same mapping removal');
  await React.act(async()=>router.navigate('/app/users/t/2100/2103/r/'+fixture.otherId));
  await until(()=>document.querySelector('[data-section-id="user-account-access"]'),'existing Security');
  check(document.querySelectorAll('[data-bs-section="form"]').length===4,'existing four Security sections retained');
  // Warm caches before mutating Security. First-load checks cannot detect stale cross-tab data.
  const gridCalls=gid=>calls.filter(x=>x.path==='/api/grids/query'&&x.body?.GridId===gid&&x.status===200).length;
  async function visit(url,section){await React.act(async()=>router.navigate(url));await until(()=>document.querySelector('[data-section-id="'+section+'"] .edg-footer'),'warm '+section);}
  const userPath=child=>'/app/users/t/2100/'+child+'/r/'+fixture.otherId;
  const betaPath='/app/roles/t/2200/2203/r/'+fixture.betaId;
  await visit(userPath(2104),'user-sessions');
  await until(()=>document.querySelector('[data-section-id="user-sessions"]').textContent.includes('Active'),'target has active sessions before disable');
  await visit(userPath(2105),'user-activity');
  const activityBefore=gridCalls(1027),sessionsBefore=gridCalls(1026),usersBefore=gridCalls(1024);
  await visit(userPath(2106),'user-roles');
  await visit(betaPath,'role-users');
  const rolesBefore=gridCalls(1028),reverseBefore=gridCalls(1029);
  await React.act(async()=>router.navigate(userPath(2103)));
  await until(()=>document.querySelector('[data-section-id="user-account-access"]'),'Security before disable');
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
  await securityAction('user-account-access','Disable account');
  await until(()=>calls.some(x=>x.path==='/api/users/'+fixture.otherId+'/security/actions'&&x.body?.action==='disable'&&x.status===200),'disable target');
  await visit(userPath(2105),'user-activity');
  await until(()=>gridCalls(1027)>activityBefore&&document.querySelector('[data-section-id="user-activity"]').textContent.includes('disable'),'cached Activity refresh after disable');
  check(true,'Security action refreshes preloaded Activity and displays committed audit event');
  await visit(userPath(2104),'user-sessions');
  await until(()=>gridCalls(1026)>sessionsBefore&&document.querySelector('[data-section-id="user-sessions"]').textContent.includes('Revoked'),'cached Sessions refresh after disable');
  check(![...document.querySelectorAll('[data-section-id="user-sessions"] td')].some(x=>x.textContent.trim()==='Active'),'disabled User sessions become Revoked without manual refresh');
  await React.act(async()=>router.navigate('/app/users'));
  await until(()=>gridCalls(1024)>usersBefore&&rowFor('EMP-002'),'cached Users List refresh after disable');
  check(true,'Security action invalidates preloaded Users List');
  await visit(userPath(2106),'user-roles');
  await until(()=>gridCalls(1028)>rolesBefore,'membership refresh after disable');
  await visit(betaPath,'role-users');
  await until(()=>gridCalls(1029)>reverseBefore,'reverse membership refresh after disable');
  check(true,'Security action refreshes both membership views and preserves links');
  await React.act(async()=>router.navigate(userPath(2103)));
  await until(()=>document.querySelector('[data-section-id="user-account-access"]'),'Security before enable');
  await securityAction('user-account-access','Enable account');
  await until(()=>calls.some(x=>x.path==='/api/users/'+fixture.otherId+'/security/actions'&&x.body?.action==='enable'&&x.status===200),'enable target with updated rowVersion');
  check(true,'Security summary refresh supplies current rowVersion for subsequent enable');

  // Exercise both continuations of the existing dirty guard, in addition to Cancel above.
  await visit(userPath(2106),'user-roles');
  await sectionAction('user-roles','Assign Role');await choose('UI Role Alpha Renamed');
  await React.act(async()=>tab('Activity').click());
  await until(()=>document.querySelector('[role="alertdialog"]'),'dirty guard before discard');
  await React.act(async()=>[...document.querySelectorAll('[role="alertdialog"] button')].find(x=>/Discard/i.test(x.textContent)).click());
  await until(()=>!form()&&document.querySelector('[data-section-id="user-activity"]'),'discard continues navigation');
  check(true,'dirty assignment Discard continues navigation without saving');
  await visit(userPath(2106),'user-roles');
  check(!document.querySelector('[data-section-id="user-roles"]').textContent.includes('UI Role Alpha Renamed'),'discard leaves Role unassigned');
  await sectionAction('user-roles','Assign Role');await choose('UI Role Alpha Renamed');
  await React.act(async()=>tab('Activity').click());
  await until(()=>document.querySelector('[role="alertdialog"]'),'dirty guard before save');
  await React.act(async()=>[...document.querySelectorAll('[role="alertdialog"] button')].find(x=>x.textContent.trim()==='Save').click());
  await until(()=>!form()&&!document.querySelector('[role="alertdialog"]')&&document.querySelector('[data-section-id="user-activity"]'),'save continues navigation');
  await visit(userPath(2106),'user-roles');
  await until(()=>document.querySelector('[data-section-id="user-roles"]').textContent.includes('UI Role Alpha Renamed'),'guard Save persisted assignment');
  check(true,'dirty assignment Save persists then continues navigation');
  await sectionAction('user-roles','Assign Role');await choose('UI Role Beta');
  const beforeUnload=new window.Event('beforeunload',{cancelable:true});window.dispatchEvent(beforeUnload);
  check(beforeUnload.defaultPrevented,'dirty assignment participates in existing document-leave guard');
  await React.act(async()=>tab('Activity').click());
  await until(()=>document.querySelector('[role="alertdialog"]'),'dirty guard before failed save');
  await React.act(async()=>[...document.querySelectorAll('[role="alertdialog"] button')].find(x=>x.textContent.trim()==='Save').click());
  await until(()=>form()?.textContent.includes('already assigned')&&!document.querySelector('[role="alertdialog"]'),'failed guard Save retains editor');
  check(window.location.pathname===userPath(2106)&&form().querySelector('.bs-entity-lookup input').value==='UI Role Beta','failed guard Save blocks navigation and retains draft');
  await React.act(async()=>[...form().querySelectorAll('button')].find(x=>x.textContent.trim()==='Cancel').click());
  await until(()=>!form(),'close failed guard editor');
  const cleanUnload=new window.Event('beforeunload',{cancelable:true});window.dispatchEvent(cleanUnload);
  check(!cleanUnload.defaultPrevented,'closed assignment leaves no stale document-leave guard');
  fs.writeFileSync(path.join(output,'host-linking-results.json'),JSON.stringify({checks,renderer:'JSDOM',hostPortsMocked:false,http:'real cookie/API/SQL',visualLayoutVerified:false},null,2));
 }finally{await React.act(async()=>reactRoot.unmount());router.dispose();dom.window.close();global.fetch=nativeFetch;global.Request=NativeRequest;await http.dispose();}
 console.log('PASS:',checks,'User Role linking complete-host checks.');
})().then(()=>process.exit(0)).catch(error=>{console.error(error);process.exit(1);});
