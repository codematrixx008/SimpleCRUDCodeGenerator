const {securePost}=require('./credential-envelope.cjs');
// Opt-in real HTTP: disposable UserAccountTabs.Smoke database and private email pickup.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const {request}=require('playwright');
const fixturePath=process.env.PTS_TEST_FIXTURE;if(!fixturePath||!process.env.PTS_TEST_MAIL)throw Error('Disposable fixture and email pickup required.');
const f=JSON.parse(fs.readFileSync(fixturePath));const baseURL=process.env.PTS_TEST_API_URL||'http://127.0.0.1:5089';let checks=0;
const check=(v,t)=>{assert.ok(v,t);checks++;console.log('PASS:',t);};
async function client(code,password='Demo-Employee-2026!'){
 const c=await request.newContext({baseURL});let token=(await(await c.get('/api/auth/antiforgery')).json()).token;
 const post=(url,data)=>securePost(c,url,{data,headers:{'X-CSRF-Token':token}});
 if(code){const r=await post('/api/auth/login',{userCode:code,password});assert.equal(r.status(),200,await r.text());token=(await(await c.get('/api/auth/antiforgery')).json()).token;}
 return {c,post};
}
const payload=(grid,id)=>({GridId:grid,PageNumber:1,PageSize:10,IncludeSchema:true,ContextIds:{userId:id},ColumnIds:grid===1026?[84902,84903,84908]:[85002,85003,85004,85005,85006],Sort:[{ColumnId:grid===1026?84901:85001,Direction:'asc'}]});
(async()=>{
 const op=await client('EMP-001'),ordinary=await client('EMP-002'),anon=await client();
 try{
  const security='/api/users/'+f.otherId+'/security';
  check((await anon.c.get(security)).status()===401,'anonymous Security denied');check((await ordinary.c.get(security)).status()===403,'nonoperator Security denied');
  check((await ordinary.post(security+'/actions',{action:'unlock'})).status()===403,'nonoperator Security action denied');
  check((await op.c.post(security+'/actions',{data:{action:'unlock'}})).status()===400,'Security action requires CSRF');
  check((await op.c.get('/api/users/2147483647/security')).status()===404,'missing account Security is404');
  let response=await op.c.get(security);assert.equal(response.status(),200,await response.text());let summary=await response.json();
  check(summary.id===f.otherId&&summary.passwordSet&&summary.rowVersion&&!JSON.stringify(summary).includes('Hash'),'safe selected-user Security summary');
  check(response.headers()['cache-control'].includes('no-store'),'Security response no-store');
  check((await op.post(security+'/actions',{action:'bad'})).status()===422,'unknown account action rejected');
  check((await op.post('/api/users/'+f.userId+'/security/actions',{action:'disable',rowVersion:summary.rowVersion})).status()===422,'operator cannot disable own account');
  let sessionRows;
  for(const grid of [1026,1027]){
   const q=payload(grid,f.otherId),r=await op.post('/api/grids/query',q);assert.equal(r.status(),200,await r.text());const data=await r.json();
   check(data.Data.Rows.every(x=>x[grid===1026?'84902':'85002']===f.otherId),'rows bound to selected user '+grid);
   check(!JSON.stringify(data).includes('SessionId')&&!JSON.stringify(data).includes('TokenHash'),'no session credential projection '+grid);
   check(r.headers()['cache-control'].includes('no-store'),'scoped grid no-store '+grid);
   const other=await op.post('/api/grids/query',payload(grid,f.userId));assert.equal(other.status(),200,await other.text());check((await other.json()).Data.Rows.every(x=>x[grid===1026?'84902':'85002']===f.userId),'switching parent re-scopes grid '+grid);
   for(const context of [{},{userId:String(f.otherId)},{userId:f.otherId,extra:1},{userId:0}])check((await op.post('/api/grids/query',{...q,ContextIds:context})).status()===400,'malformed or missing user context rejected '+grid+' '+JSON.stringify(context));
   for(const route of ['query','chooser-metadata','distinct-values','export'])check((await ordinary.post('/api/grids/'+route,{...q,ColumnId:grid===1026?84908:85004,Format:'csv'})).status()===403,'nonoperator generic surface denied '+grid+' '+route);
   check((await ordinary.c.get('/api/grids/'+grid+'/preferences')).status()===403,'nonoperator preferences denied '+grid);
   check((await op.c.get('/api/grids/'+grid+'/preferences')).status()===200,'approved preference metadata '+grid);
   check((await op.post('/api/grids/export',{...q,Format:'csv'})).status()===403,'administration export remains disabled '+grid);
   const distinct=await op.post('/api/grids/distinct-values',{...q,ColumnId:grid===1026?84908:85004});check(distinct.status()===200,'same-SP selected-user distinct '+grid);
   if(grid===1026)sessionRows=data.Data.Rows;
  }
  check((await op.post(security+'/actions',{action:'revoke-selected',sessionIds:[f.foreignSessionId]})).status()===404,'foreign-user session reference rejected');
  const active=sessionRows.find(x=>x['84908']==='Active');assert.ok(active,'seeded active session');
  check((await op.post(security+'/actions',{action:'revoke-selected',sessionIds:[Number(active['84901'])]})).status()===200,'selected session revoked via safe public reference');
  check((await op.post(security+'/actions',{action:'revoke-selected',sessionIds:[]})).status()===422,'empty revoke selection rejected');
  let sent=await op.post(security+'/actions',{action:'send-password-reset'});assert.equal(sent.status(),200,await sent.text());check((await sent.json()).delivered===true,'reset delivered through existing email pickup service');
  const mails=fs.readdirSync(process.env.PTS_TEST_MAIL).map(n=>path.join(process.env.PTS_TEST_MAIL,n)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs);
  let token;for(const file of mails){const content=fs.readFileSync(file,'utf8').replace(/=\r?\n/g,'').replace(/=23/g,'#');token=content.match(/reset-password#([A-Za-z0-9_-]{43})/)?.[1];if(token)break;}
  assert.ok(token,'one-time reset link in private email');check(!JSON.stringify(await(await op.c.get(security)).json()).includes(token),'raw reset token absent from safe summary');
  check((await anon.post('/api/auth/reset-password',{token,password:'short'})).status()===422,'reset password validation');
  const newPassword='Updated-Employee-2026!';const done=await anon.post('/api/auth/reset-password',{token,password:newPassword});assert.equal(done.status(),204,await done.text());check(true,'public one-use reset completes over actual HTTP/SQL');
  check((await anon.post('/api/auth/reset-password',{token,password:newPassword})).status()===422,'replayed reset rejected');
  check((await ordinary.c.get('/api/auth/me')).status()===401,'password reset invalidates existing target cookie session');
  check((await anon.post('/api/auth/login',{userCode:'EMP-002',password:'Demo-Employee-2026!'})).status()===401,'old password no longer authenticates');
  check((await anon.post('/api/auth/login',{userCode:'EMP-002',password:newPassword,rememberMe:true})).status()===200,'new password authenticates with Remember Me');
  check((await(await op.c.get(security)).json()).failedLoginCount===0,'successful login clears failed counter');
  // New sign-ins lock after five wrong valid-length passwords; current valid sessions survive.
  const wrong=await client();try{
   for(let i=0;i<5;i++)assert.equal((await wrong.post('/api/auth/login',{userCode:'EMP-002',password:'Wrong-Password-2026!'})).status(),401);
   summary=await(await op.c.get(security)).json();check(summary.failedLoginCount===5&&Date.parse(summary.lockedUntilUtc)>Date.now(),'HTTP failed-login lockout persisted');
   check((await wrong.post('/api/auth/login',{userCode:'EMP-002',password:newPassword})).status()===401,'locked account rejects correct password');
   check((await anon.c.get('/api/auth/me')).status()===200,'lockout does not terminate existing valid session');
  }finally{await wrong.c.dispose();}
  check((await op.post(security+'/actions',{action:'unlock'})).status()===200,'operator unlock action');
  const stale=summary.rowVersion;check((await op.post(security+'/actions',{action:'disable',rowVersion:stale})).status()===409,'stale HTTP Security rowVersion rejected');
  summary=await(await op.c.get(security)).json();check((await op.post(security+'/actions',{action:'disable',rowVersion:summary.rowVersion})).status()===200,'operator disables selected user');
  check((await anon.c.get('/api/auth/me')).status()===401,'disable revokes active user session');
  summary=await(await op.c.get(security)).json();check((await op.post(security+'/actions',{action:'enable',rowVersion:summary.rowVersion})).status()===200,'operator re-enables selected user');
  check((await op.post(security+'/actions',{action:'send-activation'})).status()===422,'activated account cannot be re-activated');
  const history=await op.post('/api/grids/query',{...payload(1027,f.otherId),PageSize:100,Sort:[{ColumnId:85001,Direction:'desc'}]});assert.equal(history.status(),200,await history.text());const rows=(await history.json()).Data.Rows;
  check(rows.some(x=>x['85004']==='PasswordReset'&&x['85003']===f.otherId)&&rows.some(x=>x['85004']==='disable'&&x['85003']===f.userId),'history distinguishes account action actor from target');
  check(rows.every(x=>!JSON.stringify(x).includes(token)),'account activity excludes credential/reset token');
  check((await op.post('/api/grids/query',{GridId:1010,PageNumber:1,PageSize:10,ContextIds:{},IncludeSchema:true})).status()===200,'existing Employee GridId regression');

  const pending='/api/users/'+f.pendingId+'/security';
  const mailToken=kind=>{
   const names=fs.readdirSync(process.env.PTS_TEST_MAIL).map(n=>path.join(process.env.PTS_TEST_MAIL,n)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs);
   for(const file of names){const content=fs.readFileSync(file,'utf8').replace(/=\r?\n/g,'').replace(/=23/g,'#');const value=content.match(new RegExp('/'+kind+'#([A-Za-z0-9_-]{43})'))?.[1];if(value)return value;}
   throw Error('Private delivery missing');
  };
  check((await op.post(pending+'/actions',{action:'send-activation'})).status()===200,'pending user activation delivered through existing service');
  const oldActivation=mailToken('activate');
  check((await op.post(pending+'/actions',{action:'send-activation'})).status()===200,'resend activation uses existing latest-link behavior');
  const latestActivation=mailToken('activate');assert.notEqual(latestActivation,oldActivation);
  const activation=await client();try{
   check((await activation.post('/api/auth/activate',{token:oldActivation,password:'Activated-Employee-2026!'})).status()===422,'replaced activation link rejected');
   check((await activation.post('/api/auth/activate',{token:latestActivation,password:'Activated-Employee-2026!'})).status()===204,'latest activation link sets password');
   check((await activation.post('/api/auth/activate',{token:latestActivation,password:'Activated-Employee-2026!'})).status()===422,'activation remains one-use');
   const activeSummary=await(await op.c.get(pending)).json();check(activeSummary.isActivated&&activeSummary.passwordSet&&activeSummary.passwordChangedUtc.endsWith('Z'),'Security updates from actual activation facts');
   check((await activation.post('/api/auth/login',{userCode:'TAB-PENDING',password:'Activated-Employee-2026!'})).status()===200,'newly activated account authenticates');
   const csrf=(await(await activation.c.get('/api/auth/antiforgery')).json()).token;
   check((await activation.c.post('/api/auth/logout',{data:{},headers:{'X-CSRF-Token':csrf}})).status()===204,'existing logout works with transactional account audit');
   const events=await op.post('/api/grids/query',{...payload(1027,f.pendingId),PageSize:100});assert.equal(events.status(),200,await events.text());const names=(await events.json()).Data.Rows.map(x=>x['85004']);
   check(names.includes('Activation')&&names.includes('Login')&&names.includes('Logout'),'activation/login/logout appear in actual account history');
  }finally{await activation.c.dispose();}
  fs.writeFileSync(path.join(path.dirname(fixturePath),'http-tabs-results.json'),JSON.stringify({checks,http:'real cookie/CSRF/API/SQL and private email pickup'},null,2));console.log('PASS:',checks,'User child-tab HTTP checks.');
 }finally{await op.c.dispose();await ordinary.c.dispose();await anon.c.dispose();}
})().catch(e=>{console.error(e);process.exitCode=1;});
