import { encryptCredential } from '../../framework/security/credentials/credentialEncryption';
import { appBrand } from '../config/branding';
import { responseFailure, apiFailureError } from '../../framework/data/api/apiFailure';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { accountFetch, API_MUTATION_COMMITTED_EVENT, getAccountSessionRevision, SESSION_EXPIRED_EVENT, setAccountUserId } from '../../framework/userContext/accountSession';
import { clearGridPreferenceCache } from '../../framework/gridById/gridQuery.serverPreferences';
import { createRoleHelpers, type AccountRole } from '../../framework/userContext/accountRoles';

export interface Account {
  userId: number;
  userCode: string;
  displayName: string;
  roles: AccountRole[];
}

interface AuthState extends ReturnType<typeof createRoleHelpers> {
  account: Account | null;
  status: 'loading' | 'ready' | 'error';
  restore: (clearAccount?: boolean) => void;
  login: (userCode: string, password: string, rememberMe: boolean) => Promise<void>;
  logout: () => Promise<void>;
}

const Context = createContext<AuthState | null>(null);

export async function authWrite(route: string, body: unknown): Promise<Response> {
  const payload = route === 'login' || route === 'activate' || route === 'reset-password'
    ? await encryptCredential(route, body) : body;
  const response = await accountFetch(`/api/auth/${route}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw apiFailureError(await responseFailure(response));
  }
  return response;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [request, setRequest] = useState(0);
  const accountRef = useRef<Account | null>(null);
  const roles = useMemo(() => createRoleHelpers(account?.roles ?? []), [account]);

  const apply = useCallback((next: Account | null, resetSession = false) => {
    if (next) next = { ...next, roles: next.roles ?? [] };
    if (!next) document.title = appBrand.displayName;
    if (resetSession || accountRef.current?.userId !== next?.userId) {
      setAccountUserId(next?.userId ?? 0);
      clearGridPreferenceCache();
    }
    if (JSON.stringify(accountRef.current) !== JSON.stringify(next)) {
      accountRef.current = next;
      setAccount(next);
    }
    setStatus('ready');
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const revision = getAccountSessionRevision();
    void accountFetch('/api/auth/me', { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (!response.ok && response.status !== 401) throw Error('Could not check the session.');
      const next = response.status === 401 ? null : await response.json() as Account;
      if (!controller.signal.aborted && revision === getAccountSessionRevision()) apply(next);
    }).catch(() => { if (!controller.signal.aborted && revision === getAccountSessionRevision()) setStatus('error'); });
    const expired = () => { controller.abort(); apply(null); };
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    return () => { controller.abort(); window.removeEventListener(SESSION_EXPIRED_EVENT, expired); };
  }, [apply, request]);

  // Refresh effective roles without resetting the session revision or disturbing an open form.
  useEffect(() => {
    if (!account || status !== 'ready') return;
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (pending || controller.signal.aborted) return;
      pending = true;
      const revision = getAccountSessionRevision();
      try {
        const response = await accountFetch('/api/auth/me/observe', { signal: controller.signal, cache: 'no-store' });
        const next = response.ok ? await response.json() as Account : null;
        if (!controller.signal.aborted && revision === getAccountSessionRevision()) {
          if (response.status === 401) apply(null);
          else if (next?.userId === account.userId) apply(next);
        }
      } catch { /* Connectivity handling belongs to accountFetch; server gates remain authoritative. */ }
      finally { pending = false; }
    };
    const mutation = (event: Event) => {
      const path = (event as CustomEvent<{ path: string }>).detail?.path ?? '';
      if (/^\/api\/(roles(?:\/|$)|users\/\d+\/(roles|security)(?:\/|$))/i.test(path)) void refresh();
    };
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 60_000);
    window.addEventListener('focus', refresh);
    window.addEventListener(API_MUTATION_COMMITTED_EVENT, mutation);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(API_MUTATION_COMMITTED_EVENT, mutation);
    };
  }, [account, status, apply]);

  return <Context.Provider value={{ account, status, ...roles,
    restore: (clearAccount = false) => { if (clearAccount) apply(null, true); setStatus('loading'); setRequest(current => current + 1); },
    login: async (userCode, password, rememberMe) => {
      const response = await authWrite('login', { userCode, password, rememberMe });
      apply(await response.json() as Account, true);
    },
    logout: async () => { await authWrite('logout', {}); apply(null, true); },
  }}>{children}</Context.Provider>;
}

export function useAuth() {
  const auth = useContext(Context);
  if (!auth) throw Error('AuthProvider is missing.');
  return auth;
}
