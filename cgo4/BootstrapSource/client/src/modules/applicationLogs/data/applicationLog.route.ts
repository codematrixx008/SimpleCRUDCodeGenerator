import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';
import { applicationLogService } from './applicationLog.service';

// The existing route resolver validates access/existence without preloading diagnostic contents.
export const applicationLogRecords: ModuleRecordAdapter = {
  ensure: (_environment, id, signal) =>
    applicationLogService.reference(id, signal ?? new AbortController().signal),
};
