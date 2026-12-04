const { publicEncrypt, randomBytes, createCipheriv, constants } = require('node:crypto');
const assert = require('node:assert/strict');
function seal(challenge, operation, body) {
  const key = randomBytes(32), iv = randomBytes(12);
  try {
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify({...body, operation, challengeId:challenge.challengeId}), 'utf8'), cipher.final()]);
    const wrapped = publicEncrypt({key:Buffer.from(challenge.publicKey,'base64'),format:'der',type:'spki',padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key);
    return {challengeId:challenge.challengeId,keyId:challenge.keyId,wrappedKey:wrapped.toString('base64'),iv:iv.toString('base64'),ciphertext:ciphertext.toString('base64'),tag:cipher.getAuthTag().toString('base64')};
  } finally {key.fill(0);}
}
async function securePost(context,url,options) {
  const operation = url.match(/\/auth\/(login|activate|reset-password)$/)?.[1];
  if (!operation || !options.data || !Object.hasOwn(options.data,'password')) return context.post(url,options);
  const challenge = await context.post('/api/auth/credential-challenge',{headers:options.headers,data:{operation}});
  assert.equal(challenge.status(),200);
  return context.post(url,{...options,data:seal(await challenge.json(),operation,options.data)});
}
module.exports={seal,securePost};
