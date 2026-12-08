import { accountFetch } from '../../userContext/accountSession';
import { apiFailureError, responseFailure } from '../../data/api/apiFailure';

export type CredentialOperation = 'login' | 'activate' | 'reset-password';
interface Challenge { challengeId: string; keyId: string; publicKey: string; expiresUtc: string }
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

export async function encryptCredential(operation: CredentialOperation, body: unknown) {
  if (!globalThis.crypto?.subtle) throw new Error('Secure browser context required for sign-in. Use HTTPS.');
  const response = await accountFetch('/api/auth/credential-challenge', {
    method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operation }),
  });
  if (!response.ok) throw apiFailureError(await responseFailure(response));
  const challenge = await response.json() as Challenge;
  const publicKey = await crypto.subtle.importKey('spki', Uint8Array.from(atob(challenge.publicKey), c => c.charCodeAt(0)), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify({ ...(body as object), operation, challengeId: challenge.challengeId }));
  try {
    const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt']);
    const wrapped = await crypto.subtle.encrypt('RSA-OAEP', publicKey, rawKey);
    const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, plaintext));
    return { challengeId: challenge.challengeId, keyId: challenge.keyId, wrappedKey: base64(new Uint8Array(wrapped)), iv: base64(iv), ciphertext: base64(encrypted.slice(0, -16)), tag: base64(encrypted.slice(-16)) };
  } finally { rawKey.fill(0); plaintext.fill(0); }
}
