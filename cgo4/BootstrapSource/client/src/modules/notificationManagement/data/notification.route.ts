import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';
import { getPublishedNotice } from './publishingApi';

export const publishedRecords: ModuleRecordAdapter = {
  ensure: (_environment, id, signal) => getPublishedNotice(id, false, signal ?? AbortSignal.timeout(15000)),
};
