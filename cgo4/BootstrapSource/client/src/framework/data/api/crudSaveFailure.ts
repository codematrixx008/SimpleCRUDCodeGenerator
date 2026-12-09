import { ApiRequestError } from './crudApi';
import { normalizeApiFailure, failureMessage } from './apiFailure';

export function crudQueryError(error: unknown) {
  const data = error instanceof ApiRequestError
    ? { errors: error.errors, code: error.code, issues: error.issues, status: error.status, traceId: error.traceId, category: error.category }
    : undefined;
  return { status: 'CUSTOM_ERROR' as const, error: error instanceof Error ? error.message : String(error),
    ...(data && { data }) };
}

export function getCrudSaveFailure(error: unknown, fallback = 'Save failed.') {
  const failure = normalizeApiFailure(error, fallback);
  return { ok: false as const,
    message: failureMessage(error, fallback), errors: failure.errors, traceId: failure.traceId };
}
