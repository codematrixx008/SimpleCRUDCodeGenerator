import { skillApi } from './skill.queries';
import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';

export const skillRecords: ModuleRecordAdapter = {
  async ensure(environment, id) {
    const query = environment.store.dispatch(
      skillApi.endpoints.getSkill.initiate(Number(id), { subscribe: false }),
    );
    try {
      await query.unwrap();
    } finally {
      query.unsubscribe();
    }
  },
};
