// Actual cookie/CSRF/API/SQL reference master regression; disposable records only.
const assert=require('node:assert/strict');const {client}=require('./account-test.cjs');
(async()=>{assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL,'1');const account=client();assert.equal((await account.login()).status,200);let count=0;
 async function expect(route,options,status){const r=await account.request(route,options);assert.equal(r.status,status,route+': '+JSON.stringify(r.value));count++;return r.value;}
 const suffix=Date.now().toString(36),route='/departments';let record;
 try{
 record=await expect(route,{method:'POST',body:{code:'VR'+suffix,name:'Runtime '+suffix,isActive:true,cityName:'पुणे',category:null}},201);assert.ok(record.id>0&&record.rowVersion);assert.equal(record.cityName,'पुणे');
 assert.equal((await expect(route+'/'+record.id,{},200)).name,record.name);
 await expect(route,{method:'POST',body:{code:record.code,name:'Duplicate',isActive:true}},422);
 const updated=await expect(route+'/'+record.id,{method:'PATCH',body:{rowVersion:record.rowVersion,name:'Changed '+suffix}},200);assert.notEqual(updated.rowVersion,record.rowVersion);assert.equal(updated.code,record.code);
 await expect(route+'/'+record.id,{method:'PATCH',body:{rowVersion:record.rowVersion,name:'Stale'}},409);
 await expect(route+'/'+record.id,{method:'PATCH',body:{rowVersion:updated.rowVersion,name:''}},422);
 await expect(route,{method:'POST',body:{code:'INVALID',name:'Invalid',unexpected:true}},422);
 await expect(route+'/'+record.id,{method:'DELETE'},200);await expect(route+'/'+record.id,{},404);record=null;
 console.log(`PASS ${count} actual CRUD, Unicode, duplicate, sparse PATCH, rowVersion, validation and deletion checks.`);
 }finally{if(record)await account.request(route+'/'+record.id,{method:'DELETE'});}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
