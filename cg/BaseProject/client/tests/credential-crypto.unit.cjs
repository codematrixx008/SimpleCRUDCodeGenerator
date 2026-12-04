const assert = require('node:assert/strict');
const {generateKeyPairSync,privateDecrypt,createDecipheriv,constants}=require('node:crypto');
const {readFileSync}=require('node:fs');
const ts=require('typescript');
const {seal}=require('./credential-envelope.cjs');
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:3072});
const challenge={challengeId:'A'.repeat(64),keyId:'test',publicKey:publicKey.export({type:'spki',format:'der'}).toString('base64')};
const source=readFileSync(require('node:path').join(__dirname,'../src/framework/security/credentials/credentialEncryption.ts'),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const exportsObject={};
new Function('require','exports',js)(name=>name.includes('accountSession')?{accountFetch:async()=>({ok:true,json:async()=>challenge})}:{},exportsObject);
function open(e){const key=privateDecrypt({key:privateKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},Buffer.from(e.wrappedKey,'base64'));const d=createDecipheriv('aes-256-gcm',key,Buffer.from(e.iv,'base64'));d.setAuthTag(Buffer.from(e.tag,'base64'));return JSON.parse(Buffer.concat([d.update(Buffer.from(e.ciphertext,'base64')),d.final()]));}
(async()=>{for(const operation of ['login','activate','reset-password']){const body={password:'密'.repeat(128),userCode:'TEST',rememberMe:true};const e=await exportsObject.encryptCredential(operation,body);assert.deepEqual(open(e),{...body,operation,challengeId:challenge.challengeId});assert.ok(!JSON.stringify(e).includes(body.password));assert.deepEqual(open(seal(challenge,operation,body)),open(e));const bad=Buffer.from(e.tag,'base64');bad[0]^=1;assert.throws(()=>open({...e,tag:bad.toString('base64')}));assert.notEqual((await exportsObject.encryptCredential(operation,body)).ciphertext,e.ciphertext);}console.log('PASS: actual frontend Web Crypto / Node interoperability, Unicode, three operations, randomization and tamper rejection');})().catch(e=>{console.error(e);process.exitCode=1;});
