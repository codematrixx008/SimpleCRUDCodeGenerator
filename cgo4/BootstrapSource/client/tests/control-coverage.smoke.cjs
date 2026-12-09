const {securePost}=require('./credential-envelope.cjs');
// Opt-in real cookie/CSRF/API/SQL tests on ControlCoverage.Smoke's disposable fixture.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const {request}=require('playwright');
const file=process.env.PTS_TEST_FIXTURE;if(!file)throw Error('Disposable fixture required.');const f=JSON.parse(fs.readFileSync(file));let checks=0;const check=(ok,label)=>{assert.ok(ok,label);checks++;console.log('PASS:',label)};
(async()=>{const c=await request.newContext({baseURL:process.env.PTS_TEST_API_URL});try{
let token=(await(await c.get('/api/auth/antiforgery')).json()).token;
let login=await securePost(c,'/api/auth/login',{headers:{'X-CSRF-Token':token},data:{userCode:'EMP-001',password:'Demo-Employee-2026!'}});assert.equal(login.status(),200,await login.text());token=(await(await c.get('/api/auth/antiforgery')).json()).token;
const write=async(method,url,data)=>{const r=await c[method](url,{headers:{'X-CSRF-Token':token},data});return r;};
const emp='/api/employees/'+f.employeeId;
let e=await(await c.get(emp)).json();check(e.remoteWorkAllowed===false&&e.preferredContactMethods.length===0,'upgraded Employee loads safe defaults');
let res=await write('patch',emp,{rowVersion:e.rowVersion,remoteWorkAllowed:true,preferredContactMethods:['sms','email']});assert.equal(res.status(),200,await res.text());e=await res.json();check(e.remoteWorkAllowed&&e.preferredContactMethods.join(',')==='email,sms','Employee switch and multi-select roundtrip canonical values');
const stale=e.rowVersion;res=await write('patch',emp,{rowVersion:e.rowVersion,description:'Coverage test'});assert.equal(res.status(),200);e=await res.json();check(e.preferredContactMethods.length===2&&e.remoteWorkAllowed,'omitted Employee fields retained');
check((await write('patch',emp,{rowVersion:stale,remoteWorkAllowed:false})).status()===409,'existing Employee rowVersion protected');
for(const v of [null,'email',['fax'],['email','email'],[1]])check((await write('patch',emp,{rowVersion:e.rowVersion,preferredContactMethods:v})).status()===422,'Employee invalid array rejected '+JSON.stringify(v));
res=await write('patch',emp,{rowVersion:e.rowVersion,preferredContactMethods:[]});assert.equal(res.status(),200);e=await res.json();check(e.preferredContactMethods.length===0,'empty Employee array clears selection');
res=await write('post','/api/departments',{code:'COV_DEP',name:'Coverage Department',isActive:true,cityName:null,category:'support'});assert.equal(res.status(),201,await res.text());let d=await res.json();f.departmentId=d.id;check(d.category==='support','Department category create roundtrip');
res=await write('patch','/api/departments/'+d.id,{rowVersion:d.rowVersion,name:'Coverage Department edited'});assert.equal(res.status(),200);d=await res.json();check(d.category==='support','omitted category retained');
check((await write('patch','/api/departments/'+d.id,{rowVersion:d.rowVersion,category:'invalid'})).status()===422,'invalid category rejected');
res=await write('patch','/api/departments/'+d.id,{rowVersion:d.rowVersion,category:null});assert.equal(res.status(),200);check((await res.json()).category===null,'explicit null category clears');
res=await write('post','/api/skills',{code:'COV_SKILL',name:'Coverage Skill',isActive:true,applicationAreas:['web','data']});assert.equal(res.status(),201,await res.text());let s=await res.json();f.skillId=s.id;check(s.applicationAreas.join(',')==='data,web','searchable Skill multi-select create roundtrip');
res=await write('patch','/api/skills/'+s.id,{name:'Coverage Skill edited'});assert.equal(res.status(),200);check((await res.json()).applicationAreas.length===2,'omitted Skill areas retained');
for(const v of [null,'web',['unknown'],['web','web'],[1]])check((await write('patch','/api/skills/'+s.id,{applicationAreas:v})).status()===422,'invalid Skill array rejected '+JSON.stringify(v));
res=await write('patch','/api/skills/'+s.id,{applicationAreas:[]});assert.equal(res.status(),200);check((await res.json()).applicationAreas.length===0,'empty Skill array clears');
for(const gid of [1010,1011,1012])check((await write('post','/api/grids/query',{GridId:gid,PageNumber:1,PageSize:10,IncludeSchema:true})).status()===200,'existing list GridId retained '+gid);
fs.writeFileSync(file,JSON.stringify(f));fs.writeFileSync(path.join(path.dirname(file),'http-controls-results.json'),JSON.stringify({checks,http:'real cookie/CSRF/API/SQL'},null,2));
}finally{await c.dispose()}})().catch(e=>{console.error(e);process.exitCode=1});
