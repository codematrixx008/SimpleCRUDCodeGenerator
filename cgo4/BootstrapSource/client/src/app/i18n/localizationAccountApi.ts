import { responseFailure, failureMessage } from '../../framework/data/api/apiFailure';
import { accountFetch } from '../../framework/userContext/accountSession';
export const accountLocalizationEnabled = import.meta.env.VITE_ACCOUNT_LOCALIZATION === 'true';

export class LocalizationRequestError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string, public readonly traceId?: string) { super(message); }
}

/** Same-origin requests allow the deployment's authenticated gateway to forward its bearer token. */
export async function localizationRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await accountFetch('/api' + path, {
    ...options,
    credentials: 'same-origin',
    headers: { ...(options.body ? {'Content-Type': 'application/json'} : {}), ...options.headers },
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) { const failure = await responseFailure(response, body); throw new LocalizationRequestError(failureMessage(failure), response.status, failure.code, failure.traceId); }
  return body as T;
}
