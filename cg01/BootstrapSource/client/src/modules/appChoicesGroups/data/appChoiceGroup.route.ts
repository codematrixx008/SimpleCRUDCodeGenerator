import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';
import { AppChoiceGroupService } from './appChoiceGroup.service';

export const appChoiceGroupRecords: ModuleRecordAdapter = {
  ensure: async (_environment, id, signal) => {
    await AppChoiceGroupService.get(Number(id), { signal });
  },
};
