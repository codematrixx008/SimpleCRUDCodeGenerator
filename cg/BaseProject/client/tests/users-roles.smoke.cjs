const {securePost}=require('./credential-envelope.cjs');
// Opt-in real cookie/CSRF/API tests against UsersRoles.Smoke's disposable fixture.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {request}=require('playwright');
const fixturePath=process.env.PTS_TEST_FIXTURE;if(!fixturePath)throw Error('PTS_TEST_FIXTURE is required; use a disposable test database.');
const fixture=JSON.parse(fs.readFileSync(fixturePath)),baseURL=process.env.PTS_TEST_API_URL||'http://127.0.0.1:5089';
let checks=0;function check(value,title){assert.ok(value,title);checks++;console.log('PASS:',title)}
async function login(userCode){const context=await request.newContext({baseURL});let token=(await(await context.get('/api/auth/antiforgery')).json()).token;const result=await securePost(context,'/api/auth/login',{headers:{'X-CSRF-Token':token},data:{userCode,password:'Demo-Employee-2026!'}});assert.equal(result.status(),200,await result.text());token=(await(await context.get('/api/auth/antiforgery')).json()).token;return{context,post:(url,data)=>context.post(url,{data,headers:{'X-CSRF-Token':token}}),patch:(url,data)=>context.patch(url,{data,headers:{'X-CSRF-Token':token}}),put:(url,data)=>context.put(url,{data,headers:{'X-CSRF-Token':token}}),del:url=>context.delete(url,{headers:{'X-CSRF-Token':token}})}}
(async()=>{
const anonymous=await request.newContext({baseURL}),operator=await login('EMP-001'),other=await login('EMP-002');
try{
check((await anonymous.get('/api/users/'+fixture.userId)).status()===401,'anonymous account read denied');
check((await anonymous.get('/api/roles/'+fixture.roleId)).status()===401,'anonymous Role read denied');
check((await(await operator.context.get('/api/users/access')).json()).allowed===true,'configured operator capability enabled');
check((await(await other.context.get('/api/users/access')).json()).allowed===false,'ordinary signed-in account has no management authority');
const u=await operator.context.get('/api/users/'+fixture.userId);assert.equal(u.status(),200,await u.text());const user=await u.json();
check(user.id===fixture.userId&&user.userCode==='EMP-001'&&user.createdUtc.endsWith('Z')&&user.activatedUtc.endsWith('Z'),'existing account Detail is safe typed data with explicit UTC');
check(!Object.keys(user).some(k=>/password|hash|token|session/i.test(k)),'User Detail never returns credential properties');
check(/no-store/.test(u.headers()['cache-control']),'User Detail cannot be cached');
check((await operator.context.get('/api/users/2147483647')).status()===404,'missing account returns 404');
check((await operator.post('/api/users/'+fixture.userId,{displayName:'SHOULD NOT WRITE'})).status()===405,'Users has no write endpoint');
const payload=grid=>({GridId:grid,PageNumber:1,PageSize:25,IncludeSchema:true,ContextIds:{},Filters:{Columns:{},Advanced:{Id:'root',Combinator:'and',Rules:[]}},Sort:[{ColumnId:grid===1024?84701:84801,Direction:'asc'}],Search:''});
for(const [grid,key]of [[1024,84701],[1025,84801]]){
 const response=await operator.post('/api/grids/query',payload(grid));assert.equal(response.status(),200,await response.text());const value=await response.json();
 check(value.Schema.RowIdColumnId===key&&value.Data.Rows.length>0,'actual registered GridId schema/rows '+grid);
 check(/no-store/.test(response.headers()['cache-control']),'administration grid no-store '+grid);
 const pref=await operator.context.get('/api/grids/'+grid+'/preferences');assert.equal(pref.status(),200,await pref.text());check((await pref.json()).GridId===grid,'registered preference metadata resolves '+grid);
 const chooser=await operator.post('/api/grids/chooser-metadata',{GridId:grid});assert.equal(chooser.status(),200,await chooser.text());check(!JSON.stringify(await chooser.json()).includes('PasswordHash'),'approved chooser metadata '+grid);
 const distinct=await operator.post('/api/grids/distinct-values',{...payload(grid),ColumnId:grid===1024?84705:84805});assert.equal(distinct.status(),200,await distinct.text());check(Array.isArray((await distinct.json()).values),'same-SP distinct values '+grid);
 for(const [route,body] of [['/api/grids/query',payload(grid)],['/api/grids/chooser-metadata',{GridId:grid}],['/api/grids/distinct-values',{...payload(grid),ColumnId:key}],['/api/grids/export',{...payload(grid),Format:'csv'}]])check((await other.post(route,body)).status()===403,'direct nonoperator grid action denied '+grid+' '+route);
 check((await other.context.get('/api/grids/'+grid+'/preferences')).status()===403,'nonoperator preference GET denied '+grid);
 check((await other.put('/api/grids/'+grid+'/preferences',{})).status()===403,'nonoperator preference PUT denied '+grid);
 check((await other.del('/api/grids/'+grid+'/preferences')).status()===403,'nonoperator preference DELETE denied '+grid);
 check((await operator.post('/api/grids/export',{...payload(grid),Format:'csv'})).status()===403,'new administration export is not silently enabled '+grid);
}
const page2=await operator.post('/api/grids/query',{...payload(1025),PageNumber:2});assert.equal(page2.status(),200,await page2.text());check((await page2.json()).Data.Rows.length===5,'actual Role API paging matches SQL count');
check((await operator.post('/api/grids/query',{...payload(1024),ColumnIds:[84701,84708]})).status()===400,'unregistered account projection safely rejected');
const code='API_'+Date.now();let created=await operator.post('/api/roles',{code,name:'API Role',description:'Created over HTTP',isActive:true});assert.equal(created.status(),201,await created.text());let role=await created.json();
check(role.id>0&&role.rowVersion&&role.createdUtc.endsWith('Z'),'Role create uses normal CRUD API');
check((await operator.post('/api/roles',{code,name:'Duplicate'})).status()===422,'Role duplicate returns standard validation response');
check((await operator.post('/api/roles',{code:'INVALID',name:'',unexpected:'x'})).status()===422,'Role invalid/unknown fields rejected');
const saved=await operator.patch('/api/roles/'+role.id,{name:'API Updated',rowVersion:role.rowVersion});assert.equal(saved.status(),200,await saved.text());const updated=await saved.json();
check(updated.name==='API Updated'&&updated.rowVersion!==role.rowVersion,'Role update rotates concurrency token');
check((await operator.patch('/api/roles/'+role.id,{name:'STALE',rowVersion:role.rowVersion})).status()===409,'stale Role update returns 409');
for(const route of ['/api/users/'+fixture.userId,'/api/roles/'+fixture.roleId])check((await other.context.get(route)).status()===403,'direct nonoperator Detail denied '+route);
check((await other.post('/api/roles',{code:'DENIED',name:'Denied'})).status()===403,'nonoperator Role create denied');
check((await other.patch('/api/roles/'+role.id,{name:'Denied',rowVersion:updated.rowVersion})).status()===403,'nonoperator Role patch denied');
check((await other.del('/api/roles/'+role.id)).status()===403,'nonoperator Role delete denied');
check((await operator.del('/api/roles/'+role.id)).status()===200&&(await operator.context.get('/api/roles/'+role.id)).status()===404,'Role delete and missing Detail preserve existing contract');
const employee=await other.post('/api/grids/query',{...payload(1024),GridId:1010,Sort:[]});assert.equal(employee.status(),200,await employee.text());check((await employee.json()).Data.Rows.length>=2,'ordinary Employee GridId remains available');
check((await other.context.get('/api/grids/1010/preferences')).status()===200,'ordinary business-grid preferences unchanged');
fs.writeFileSync(path.join(path.dirname(fixturePath),'api-results.json'),JSON.stringify({checks,http:'real cookie/CSRF/API/SQL'},null,2));console.log('PASS:',checks,'Users/Roles HTTP checks.');
}finally{await operator.context.dispose();await other.context.dispose();await anonymous.dispose()}
})().catch(e=>{console.error(e);process.exitCode=1});
