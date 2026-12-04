import { isExpectedApiFailure } from '../data/api/apiFailure';
import { accountFetch, getAccountSessionRevision, getAccountUserId } from '../userContext/accountSession';

interface ReportScope {
  revision: number;
  seen: Map<string, number>;
  pending?: AbortController;
  windowStarted: number;
  sent: number;
}

let scope: ReportScope | undefined;
const windowMs = 60_000;
const maxBodyBytes = 16_384;

function boundedText(value: string, limit: number): string {
  // Avoid a dangling high surrogate when trimming a UTF-16 string.
  return value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '');
}

function reportBody(error: unknown, componentStack?: string | null): string {
  const payload = {
    message: boundedText(error instanceof Error ? error.message : 'Unexpected browser error', 1000),
    stack: boundedText(error instanceof Error ? error.stack ?? '' : '', 4000),
    componentStack: boundedText(componentStack ?? '', 2000),
  };
  const encoder = new TextEncoder();
  let body = JSON.stringify(payload);
  // JSON escaping and multi-byte Unicode may exceed the server's byte limit even
  // when each field meets its character limit. Trim detail before the message.
  while (encoder.encode(body).length > maxBodyBytes) {
    const key = payload.stack.length ? 'stack' : payload.componentStack.length ? 'componentStack' : 'message';
    payload[key] = boundedText(payload[key], Math.floor(payload[key].length / 2));
    body = JSON.stringify(payload);
  }
  return body;
}

export function reportClientError(error: unknown, componentStack?: string | null): void {
  try {
    const revision = getAccountSessionRevision();
    if (scope?.revision !== revision) {
      scope?.pending?.abort();
      scope = { revision, seen: new Map(), windowStarted: Date.now(), sent: 0 };
    }
    const current = scope;
    // Ordinary API rejections have already been handled by the transport/server.
    if (getAccountUserId() <= 0 || current.pending || isExpectedApiFailure(error)) return;
    const now = Date.now();
    if (now - current.windowStarted >= windowMs) {
      current.windowStarted = now;
      current.sent = 0;
    }
    if (current.sent >= 5) return;
    const message = error instanceof Error ? error.message : 'Unexpected browser error';
    const fingerprint = message.slice(0, 160) + (componentStack ?? '').slice(0, 160);
    if ((current.seen.get(fingerprint) ?? -Infinity) > now - windowMs) return;
    if (current.seen.size > 50) current.seen.clear();
    const body = reportBody(error, componentStack);
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]);
    current.seen.set(fingerprint, now);
    current.sent++;
    current.pending = controller;
    void accountFetch('/api/diagnostics/client-errors', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body, signal,
    }).catch(() => undefined).finally(() => {
      // An earlier session must never clear a newer request's pending state.
      if (current.pending === controller) current.pending = undefined;
    });
  } catch {
    // Diagnostic reporting is best effort; never report a reporter failure.
  }
}

export function installBrowserErrorReporting(): () => void {
  const onError = (event: ErrorEvent) => reportClientError(event.error);
  const onRejection = (event: PromiseRejectionEvent) => reportClientError(event.reason);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
