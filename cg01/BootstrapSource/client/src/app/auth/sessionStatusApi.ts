import { accountFetch } from '../../framework/userContext/accountSession';
import { apiFailureError, responseFailure } from '../../framework/data/api/apiFailure';
import { parseSessionStatus } from './sessionStatus';
export async function readSessionStatus(signal:AbortSignal,extend=false) {
  const response=await accountFetch('/api/auth/session/'+(extend?'extend':'status'),{
    signal,cache:'no-store',...(extend?{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}:{}),
  });
  if(!response.ok)throw apiFailureError(await responseFailure(response));
  return parseSessionStatus(await response.json());
}
