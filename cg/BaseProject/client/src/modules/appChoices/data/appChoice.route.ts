import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';
import { AppChoiceService } from './appChoice.service';

export const appChoiceRecords: ModuleRecordAdapter = {
  ensure: async (_environment, id, signal) => {
    await AppChoiceService.get(Number(id), { signal });
  },
};
