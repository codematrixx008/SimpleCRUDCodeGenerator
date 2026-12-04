import { applicationApiUrl } from '../../app/config/runtimeEnv';
import { exportFilename } from './exportFilename';
import { accountFetch, getAccountSessionRevision } from '../userContext/accountSession';
import type { exportRequest } from './exportRequest';
import { responseFailure, apiFailureError } from '../data/api/apiFailure';

export async function downloadExport(request: ReturnType<typeof exportRequest>, signal: AbortSignal) {
  const revision = getAccountSessionRevision();
  const response = await accountFetch(`${applicationApiUrl}/exports/download`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok) {
    const failure = await responseFailure(response);
    if (failure.code === 'NOTIFICATION_ACTION_REQUIRED') window.dispatchEvent(new Event('pts-notification-action-required'));
    throw apiFailureError(failure);
  }
  const blob = await response.blob();
  if (revision !== getAccountSessionRevision()) throw new DOMException('Session changed', 'AbortError');
  signal.throwIfAborted();
  const name = exportFilename(response.headers.get('Content-Disposition') ?? '', `grid-${request.GridQuery.GridId}.${request.Format}`);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    signal.throwIfAborted();
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
