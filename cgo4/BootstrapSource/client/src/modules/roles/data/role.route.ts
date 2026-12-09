import { roleApi } from './role.queries';
import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';

export const roleRecords: ModuleRecordAdapter = {
  async ensure(environment, id) {
    const query = environment.store.dispatch(
      roleApi.endpoints.getRole.initiate(Number(id), { subscribe: false }),
    );
    try {
      await query.unwrap();
    } finally {
      query.unsubscribe();
    }
  },
};
