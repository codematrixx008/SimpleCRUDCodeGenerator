import { apiRequest } from '../../../framework/data/api/crudApi';
import { ownerQuery, type OwnedSectionKey } from '../../../framework/sections/ownedSection.types';
import type { NoteRecord, NoteValues } from '../model/NoteModel';

const resource = '/notes';
const recordPath = (owner: OwnedSectionKey, id: string) =>
  `${resource}/${encodeURIComponent(id)}?${ownerQuery(owner)}`;

export const noteApi = {
  get: (owner: OwnedSectionKey, id: string, signal: AbortSignal) =>
    apiRequest<NoteRecord>(recordPath(owner, id), 'GET', undefined, { signal }),
  create: ({ entityTypeId, entityId }: OwnedSectionKey, values: NoteValues) =>
    apiRequest<NoteRecord>(resource, 'POST', {
      ...values,
      subject: values.subject.trim(),
      entityTypeId,
      entityId,
    }),
  update: (owner: OwnedSectionKey, id: string, values: NoteValues, rowVersion: string) =>
    apiRequest<NoteRecord>(recordPath(owner, id), 'PATCH', {
      ...values,
      subject: values.subject.trim(),
      rowVersion,
    }),
};
