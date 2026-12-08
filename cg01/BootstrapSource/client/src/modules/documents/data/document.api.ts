import { apiFailureError, responseFailure } from '../../../framework/data/api/apiFailure';
import { accountFetch } from '../../../framework/userContext/accountSession';
import { apiRequest } from '../../../framework/data/api/crudApi';
import { ownerQuery, type OwnedSectionKey } from '../../../framework/sections/ownedSection.types';
import type { DocumentRecord, DocumentValues } from '../model/DocumentModel';

const resource = '/documents';
const recordPath = (owner: OwnedSectionKey, id: string, action = '') =>
  `${resource}/${encodeURIComponent(id)}${action}?${ownerQuery(owner)}`;
const downloadUrl = (owner: OwnedSectionKey, id: string) =>
  `/api${recordPath(owner, id, '/content')}`;

export function fetchOwnerAccess(owner: OwnedSectionKey, signal: AbortSignal) {
  return apiRequest<{ canWrite: boolean }>(
    `${resource}/owner-access?${ownerQuery(owner)}`,
    'GET',
    undefined,
    { signal },
  );
}

export const documentApi = {
  get: (owner: OwnedSectionKey, id: string, signal: AbortSignal) =>
    apiRequest<DocumentRecord>(recordPath(owner, id), 'GET', undefined, { signal }),
  create(owner: OwnedSectionKey, values: DocumentValues, file: File) {
    const form = new FormData();
    form.set('entityTypeId', String(owner.entityTypeId));
    form.set('entityId', owner.entityId);
    form.set('title', values.title.trim());
    form.set('documentTypeChoiceId', values.documentTypeChoiceId);
    form.set('file', file);
    return apiRequest<DocumentRecord>(resource, 'POST', form);
  },
  update: (owner: OwnedSectionKey, id: string, values: DocumentValues, rowVersion: string) =>
    apiRequest<DocumentRecord>(recordPath(owner, id), 'PATCH', {
      title: values.title.trim(),
      documentTypeChoiceId: values.documentTypeChoiceId
        ? Number(values.documentTypeChoiceId)
        : null,
      rowVersion,
    }),
  replace(owner: OwnedSectionKey, id: string, rowVersion: string, file: File) {
    const form = new FormData();
    form.set('rowVersion', rowVersion);
    form.set('file', file);
    return apiRequest<DocumentRecord>(recordPath(owner, id, '/replace-file'), 'POST', form);
  },
  downloadUrl,
  async loadContent(owner: OwnedSectionKey, id: string, signal: AbortSignal): Promise<Blob> {
    const response = await accountFetch(downloadUrl(owner, id), { signal });
    if (!response.ok) throw apiFailureError(await responseFailure(response));
    return response.blob();
  },
};
