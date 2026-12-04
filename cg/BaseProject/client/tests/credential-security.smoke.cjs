// Run against a disposable API; uses no valid account and does not change real credentials.
const assert=require('node:assert/strict');
const {client}=require('./account-test.cjs');
const {seal}=require('./credential-envelope.cjs');
(async()=>{const c=client();const issue=async(operation='login')=>{const r=await c.request('/auth/credential-challenge',{method:'POST',body:{operation}});assert.equal(r.status,200);return r.value;};const send=(body,route='login')=>c.request('/auth/'+route,{method:'POST',body});const command={userCode:'NONEXISTENT-SECURITY-FIXTURE',password:'Disposable-Test-2026!'};
// Unknown plaintext field must be rejected even with valid CSRF. Bypass test helper intentionally using a direct fetch.
const csrf=await c.request('/auth/antiforgery');const raw=await fetch((process.env.PTS_TEST_API||'http://127.0.0.1:5089/api')+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf.value.token,Cookie:c.cookieHeader()},body:JSON.stringify(command)});assert.equal(raw.status,400);
const envelope=seal(await issue(),'login',command);const results=await Promise.all([send(envelope),send(envelope)]);assert.deepEqual(results.map(r=>r.status).sort(),[400,401]);
const tampered=seal(await issue(),'login',command);const tag=Buffer.from(tampered.tag,'base64');tag[0]^=1;assert.equal((await send({...tampered,tag:tag.toString('base64')})).status,400);assert.equal((await send(tampered)).status,400);
assert.equal((await send(seal(await issue(),'login',command),'activate')).status,400);console.log('PASS: plaintext rejection, concurrent replay, tamper and operation binding');})().catch(e=>{console.error(e);process.exitCode=1;});
