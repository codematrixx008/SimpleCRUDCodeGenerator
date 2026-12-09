// Semantic TypeScript contract check and real client method execution against a typed HTTP mock.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = fs.mkdtempSync(path.join(os.tmpdir(),'cg-bpo-api-'));
(async()=>{
try {
  for(const name of ['src/api/bootstrapApi.ts','src/models/generation/Bootstrap.ts']) {
    const dest=path.join(root,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(name,dest);
  }
  fs.mkdirSync(path.join(root,'src/util'),{recursive:true});
  fs.writeFileSync(path.join(root,'src/util/httpClient.ts'),`export const calls: {method:string;url:string;body?:unknown;config?:unknown}[] = [];\nconst httpClient = { async get<T>(url:string,config?:unknown):Promise<{data:T}>{calls.push({method:'GET',url,config});return {data:({operation:null}) as T};}, async post<T>(url:string,body:unknown,config?:unknown):Promise<{data:T}>{calls.push({method:'POST',url,body,config});return {data:({}) as T};}}; export default httpClient;`);
  execFileSync('tsc',['--strict','--target','ES2020','--module','commonjs','--outDir',path.join(root,'out'),path.join(root,'src/api/bootstrapApi.ts')],{stdio:'inherit'});
  const {bootstrapApi}=require(path.join(root,'out/api/bootstrapApi.js'));
  const {calls}=require(path.join(root,'out/util/httpClient.js'));
  const plan={workspaceId:'w',planId:'p',workspaceRevision:7,fingerprint:'reviewed'};
  await bootstrapApi.prepare('w');await bootstrapApi.files(plan);await bootstrapApi.content(plan,12);await bootstrapApi.downloadFile(plan,12);await bootstrapApi.download(plan);await bootstrapApi.start(plan,'op');await bootstrapApi.active('w');await bootstrapApi.status('w','op');await bootstrapApi.cancel('w','op');await bootstrapApi.recover('w');
  assert.deepEqual(calls.map(c=>[c.method,c.url]),[
    ['POST','/workspaces/w/bootstrap/prepare'],['GET','/workspaces/w/bootstrap/plans/p/files'],['GET','/workspaces/w/bootstrap/plans/p/files/12'],['GET','/workspaces/w/bootstrap/plans/p/files/12/download'],['GET','/workspaces/w/bootstrap/plans/p/download'],['POST','/workspaces/w/bootstrap/start'],['GET','/workspaces/w/bootstrap/active'],['GET','/workspaces/w/bootstrap/operations/op'],['POST','/workspaces/w/bootstrap/operations/op/cancel'],['POST','/workspaces/w/bootstrap/recover']]);
  assert.deepEqual(calls[5].body,{planId:'p',fingerprint:'reviewed',expectedWorkspaceRevision:7,operationId:'op'});
  assert.equal(calls[3].config.responseType,'blob');assert.equal(calls[4].config.responseType,'blob');
  console.log('PASS 10 Bootstrap API client calls, strict TypeScript compilation, route and review payload parity (typed mock, not live HTTP).');
}finally{fs.rmSync(root,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1;});
