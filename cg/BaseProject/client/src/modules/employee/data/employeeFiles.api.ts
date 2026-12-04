import { responseFailure, apiFailureError } from '../../../framework/data/api/apiFailure';
import { accountFetch } from '../../../framework/userContext/accountSession';
import type { ExistingFileReference } from 'my-bs-controls';
import { apiRequest } from '../../../framework/data/api/crudApi';
import { ownerQuery, type OwnedSectionKey } from '../../../framework/sections/ownedSection.types';

const route = '/api/employee-files';

export function fetchProfileOwnerAccess(owner: OwnedSectionKey, signal: AbortSignal) {
  return apiRequest<{ canWrite: boolean }>(
    `/employee-files/owner-access?${ownerQuery(owner)}`,
    'GET',
    undefined,
    { signal },
  );
}

export async function uploadEmployeeFile(
  kind: 'photo' | 'resume',
  file: File,
  signal: AbortSignal,
): Promise<ExistingFileReference> {
  const body = new FormData();
  body.set('file', file);
  const response = await accountFetch(route + '/' + kind, {
    method: 'POST',
    body,
    credentials: 'same-origin',
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw apiFailureError(await responseFailure(response, data));
  return data as ExistingFileReference;
}

export async function loadEmployeeFile(
  id: number,
  signal: AbortSignal,
): Promise<ExistingFileReference> {
  const response = await accountFetch(route + '/' + id, { credentials: 'same-origin', signal });
  if (!response.ok) throw apiFailureError(await responseFailure(response));
  return (await response.json()) as ExistingFileReference;
}

export async function loadEmployeeFileContent(id: number, signal?: AbortSignal): Promise<Blob> {
  const response = await accountFetch(route + '/' + id + '/content', {
    credentials: 'same-origin',
    signal,
  });
  if (!response.ok) throw apiFailureError(await responseFailure(response));
  return response.blob();
}

export async function downloadEmployeeFile(file: ExistingFileReference): Promise<void> {
  const url = URL.createObjectURL(await loadEmployeeFileContent(file.fileId));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
