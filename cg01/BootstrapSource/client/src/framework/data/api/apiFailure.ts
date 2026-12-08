export type FailureCategory = 'http' | 'network' | 'timeout' | 'cancelled' | 'invalid-response';
export interface NormalizedApiFailure {
  message: string;
  status?: number;
  code?: string;
  traceId?: string;
  category: FailureCategory;
  errors?: Record<string, string>;
  issues?: { field: string; code: string; params?: Record<string, string | number> }[];
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
}
function string(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value.slice(0, 2000) : undefined;
}
export function normalizeApiFailure(error: unknown, fallback = 'The request could not be completed.', headerReference?: string | null): NormalizedApiFailure {
  const top = object(error);
  const data = object(top.data ?? error);
  const numeric = typeof top.status === 'number' ? top.status : typeof data.status === 'number' ? data.status : undefined;
  const raw = top.status;
  const kind = top.category ?? data.category;
  const category: FailureCategory = kind === 'cancelled' || top.name === 'AbortError' ? 'cancelled'
    : kind === 'timeout' || raw === 'TIMEOUT_ERROR' || top.name === 'TimeoutError' ? 'timeout'
    : raw === 'PARSING_ERROR' || kind === 'invalid-response' ? 'invalid-response'
    : kind === 'network' || raw === 'FETCH_ERROR' || error instanceof TypeError ? 'network' : 'http';
  const traceId = string(headerReference) ?? string(data.traceId) ?? string(data.TraceId) ?? string(top.traceId);
  const rawErrors = object(data.errors);
  const errors = Object.fromEntries(Object.entries(rawErrors).flatMap(([key, value]) =>
    typeof value === 'string' ? [[key, value]] : Array.isArray(value) ? [[key, value.filter(x => typeof x === 'string').join(' ')]] : []));
  const issues = Array.isArray(data.issues) ? data.issues.filter(issue => {
    const item = object(issue); return typeof item.field === 'string' && typeof item.code === 'string';
  }) as NormalizedApiFailure['issues'] : undefined;
  const safeFallback = category === 'network' ? 'Unable to connect. Check your connection and try again.'
    : category === 'timeout' ? 'The request timed out. Check whether the operation completed before trying again.'
    : category === 'cancelled' ? 'The request was cancelled.' : fallback;
  // A proxy can send arbitrary HTML/text. Only use bounded JSON message fields.
  const message = category === 'cancelled' || category === 'network' || category === 'timeout' ? safeFallback
    : string(data.error) ?? string(data.Message) ?? string(data.message) ?? string(data.detail) ?? string(data.title)
      ?? string(top.message) ?? (typeof top.error === 'string' && !top.error.includes('<') ? string(top.error) : undefined) ?? safeFallback;
  return { message, status: numeric, code: string(data.code) ?? string(data.Code) ?? string(top.code), traceId,
    category, errors: Object.keys(errors).length ? errors : undefined, issues };
}
/** Recognize our transport contracts without suppressing arbitrary Error.code values. */
export function isExpectedApiFailure(error: unknown): boolean {
  const top = object(error);
  if (top.name === 'AbortError') return true;
  const category = top.category;
  if (typeof top.message === 'string' &&
      (category === 'http' || category === 'network' || category === 'timeout' ||
       category === 'cancelled' || category === 'invalid-response')) return true;
  // RTK Query unwrap rejects with the documented status/data or status/error shape.
  if (typeof top.status === 'number' && Number.isInteger(top.status) && top.status >= 400 && top.status <= 599)
    return top.data !== undefined || typeof top.code === 'string';
  return (top.status === 'FETCH_ERROR' || top.status === 'TIMEOUT_ERROR' ||
    top.status === 'PARSING_ERROR' || top.status === 'CUSTOM_ERROR') && typeof top.error === 'string';
}

export function failureMessage(error: unknown, fallback?: string): string {
  const failure = normalizeApiFailure(error, fallback);
  const suffix = failure.traceId ? ` (Reference: ${failure.traceId})` : '';
  return failure.message.endsWith(suffix) ? failure.message : failure.message + suffix;
}
export function apiFailureError(failure: NormalizedApiFailure): Error & NormalizedApiFailure {
  return Object.assign(new Error(failure.message), failure, { message: failureMessage(failure) });
}
export async function responseFailure(response: Response, body?: unknown): Promise<NormalizedApiFailure> {
  const value = body === undefined ? await response.json().catch(() => null) : body;
  return normalizeApiFailure({ status: response.status, data: value },
    `The request could not be completed (HTTP ${response.status}).`, response.headers.get('X-Request-ID'));
}
