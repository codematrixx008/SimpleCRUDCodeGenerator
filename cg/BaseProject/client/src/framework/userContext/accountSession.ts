import { responseFailure, apiFailureError, normalizeApiFailure } from '../data/api/apiFailure';
import { apiConnectivityMonitor } from '../connectivity/apiConnectivityMonitor';
let userId = 0;
let revision = 0;
let tokenRequest: Promise<string> | undefined;
let sessionProbe: Promise<boolean> | undefined;
/** Existing authenticated HTTP seam: observers classify successful write paths. */
export const API_MUTATION_COMMITTED_EVENT = 'pts-api-mutation-committed';
export interface ApiMutationCommitted { path: string; method: string; revision: number }
export const SESSION_TIMING_EVENT = 'pts-office-session-timing';
export const SESSION_EXPIRED_EVENT = 'pts-office-session-expired';

export function getAccountUserId(): number {
  return userId;
}

export function getAccountSessionRevision(): number {
  return revision;
}

export function setAccountUserId(id: number): void {
  userId = id;
  revision++;
  tokenRequest = undefined;
  sessionProbe = undefined;
  apiConnectivityMonitor.reset(revision);
}

export function getAccountRequestToken(refresh = false): Promise<string> {
  if (refresh) tokenRequest = undefined;
  if (!tokenRequest) {
    const tokenRevision = revision;
    const pending = fetch('/api/auth/antiforgery', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15000) })
      .then(async response => {
        // Antiforgery bootstrap is intentionally native fetch, but still an actual API request.
        apiConnectivityMonitor.observe({ revision: tokenRevision, path: '/api/auth/antiforgery',
          category: 'http', status: response.status, successful: response.ok });
        if (!response.ok) throw apiFailureError(await responseFailure(response));
        const result: { token?: string } = await response.json();
        if (!result.token) throw Error('Missing request verification token.');
        return result.token;
      }).catch(error => {
        const failure = normalizeApiFailure(error);
        if (failure.category === 'network' || failure.category === 'timeout')
          apiConnectivityMonitor.observe({ revision: tokenRevision, path: '/api/auth/antiforgery',
            category: failure.category });
        throw error;
      });
    tokenRequest = pending;
    void pending.catch(() => { if (tokenRequest === pending) tokenRequest = undefined; });
  }
  return tokenRequest;
}

export async function accountFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = input instanceof Request ? input : undefined;
  const target = new URL(request?.url ?? String(input), window.location.origin);
  if (target.origin !== window.location.origin) return fetch(input, init);
  const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
  const headers = new Headers(init?.headers ?? request?.headers);
  const requestRevision = revision;
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    headers.set('X-CSRF-Token', await getAccountRequestToken());
    if (revision !== requestRevision) throw new DOMException('The session changed.', 'AbortError');
  }
  let response: Response;
  try { response = await fetch(input, { ...init, headers, credentials: 'same-origin' }); }
  catch (error) {
    // User-initiated navigation cancellation is not evidence that the API is down.
    if ((error as {name?:string})?.name === 'AbortError') throw error;
    const failure = normalizeApiFailure(error);
    apiConnectivityMonitor.observe({ revision: requestRevision, path: target.pathname,
      category: failure.category, status: failure.status });
    throw apiFailureError(failure);
  }
  // All same-origin API consumers share this one reporting seam; do not duplicate RTK FETCH_ERROR reports.
  apiConnectivityMonitor.observe({ revision: requestRevision, path: target.pathname,
    category: 'http', status: response.status, successful: response.ok });
  if (userId > 0 && revision === requestRevision && response.status === 401 && !target.pathname.startsWith('/api/auth/login')) {
    if (!sessionProbe) {
      const pending = fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' })
        .then(check => check.status === 401).catch(() => false)
        .finally(() => { if (sessionProbe === pending) sessionProbe = undefined; });
      sessionProbe = pending;
    }
    if (await sessionProbe && requestRevision === revision) {
      setAccountUserId(0);
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
  }
  if(userId>0&&revision===requestRevision&&response.ok){
    if (['POST','PATCH','PUT','DELETE'].includes(method) && target.pathname.startsWith('/api/')) {
      window.dispatchEvent(new CustomEvent<ApiMutationCommitted>(API_MUTATION_COMMITTED_EVENT, { detail: { path: target.pathname, method, revision: requestRevision } }));
    }
    const expiresUtc=response.headers.get('X-PTS-Session-Expires'),absoluteExpiresUtc=response.headers.get('X-PTS-Session-Absolute'),serverUtc=response.headers.get('X-PTS-Session-Server');
    if(expiresUtc&&absoluteExpiresUtc&&serverUtc)window.dispatchEvent(new CustomEvent(SESSION_TIMING_EVENT,{detail:{revision:requestRevision,timing:{expiresUtc,absoluteExpiresUtc,serverUtc}}}));
  }
  return response;
}
