import {
  accountFetch,
  getAccountRequestToken,
  getAccountSessionRevision,
} from '../../../framework/userContext/accountSession';
import { apiFailureError, responseFailure } from '../../../framework/data/api/apiFailure';
import { ownerQuery, type OwnedSectionKey } from '../../../framework/sections/ownedSection.types';
export interface DocumentLifecycle {
  documentId: number;
  title: string;
  isDeleted: boolean;
  restoreUntilUtc: string | null;
  rowVersion: string;
}
export interface UploadResult {
  clientFileId: string;
  status: 'succeeded' | 'failed';
  documentId?: number;
  code?: string;
  message?: string;
}
const path = (owner: OwnedSectionKey, id: number) =>
  `/api/documents/${id}/lifecycle?${ownerQuery(owner)}`;
async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await accountFetch(url, init);
  if (!r.ok) throw apiFailureError(await responseFailure(r));
  return r.json() as Promise<T>;
}
export const documentLifecycleApi = {
  get: (owner: OwnedSectionKey, id: number, signal?: AbortSignal) =>
    json<DocumentLifecycle>(path(owner, id), { signal }),
  write: (
    owner: OwnedSectionKey,
    id: number,
    action: string,
    rowVersion: string,
    operationId: string,
    versionId?: number,
    signal?: AbortSignal,
  ) =>
    json<DocumentLifecycle>(`/api/documents/${id}/lifecycle/${action}?${ownerQuery(owner)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rowVersion, operationId, versionId }),
      signal,
    }),
  contentUrl: (owner: OwnedSectionKey, versionId: number) =>
    `/api/documents/versions/${versionId}/content?${ownerQuery(owner)}`,
  async content(owner: OwnedSectionKey, versionId: number, signal: AbortSignal) {
    const r = await accountFetch(this.contentUrl(owner, versionId), { signal });
    if (!r.ok) throw apiFailureError(await responseFailure(r));
    return r.blob();
  },
  async upload(
    owner: OwnedSectionKey,
    file: File,
    operationId: string,
    onProgress: (percent: number) => void,
    signal: AbortSignal,
  ): Promise<UploadResult> {
    const revision = getAccountSessionRevision(),
      token = await getAccountRequestToken();
    if (signal.aborted || revision !== getAccountSessionRevision())
      throw new DOMException('Upload cancelled.', 'AbortError');
    const form = new FormData();
    form.set(
      'manifest',
      JSON.stringify([{ clientFileId: operationId, title: file.name.slice(0, 200) }]),
    );
    form.set(`file_${operationId}`, file);
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      const abort = () => request.abort();
      const cleanup = () => signal.removeEventListener('abort', abort);
      request.open('POST', `/api/documents/batch?${ownerQuery(owner)}`);
      request.withCredentials = true;
      request.timeout = 120000;
      request.setRequestHeader('X-CSRF-Token', token);
      request.upload.onprogress = (event) => {
        if (event.lengthComputable)
          onProgress(Math.min(99, Math.floor((event.loaded / event.total) * 100)));
      };
      request.onerror = request.ontimeout = () => {
        cleanup();
        reject(
          new Error('Upload interrupted. Retry failed files using their existing references.'),
        );
      };
      request.onabort = () => {
        cleanup();
        reject(new DOMException('Upload cancelled.', 'AbortError'));
      };
      request.onload = () => {
        cleanup();
        if (revision !== getAccountSessionRevision()) {
          reject(new DOMException('The account changed.', 'AbortError'));
          return;
        }
        void (async () => {
          const response = new Response(request.responseText, {
            status: request.status,
            headers: {
              'Content-Type': request.getResponseHeader('Content-Type') ?? 'application/json',
            },
          });
          if (!response.ok) {
            if (response.status === 401) await accountFetch('/api/auth/me');
            throw apiFailureError(await responseFailure(response));
          }
          const body = (await response.json()) as { results: UploadResult[] };
          const result = body.results.find((r) => r.clientFileId === operationId);
          if (!result) throw Error('Invalid upload response.');
          resolve(result);
        })().catch(reject);
      };
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) {
        cleanup();
        reject(new DOMException('Upload cancelled.', 'AbortError'));
        return;
      }
      request.send(form);
    });
  },
};
