import { departmentApi } from './department.queries';
import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';

export const departmentRecords: ModuleRecordAdapter = {
  async ensure(environment, id) {
    const query = environment.store.dispatch(
      departmentApi.endpoints.getDepartment.initiate(Number(id), { subscribe: false }),
    );
    try {
      await query.unwrap();
    } finally {
      query.unsubscribe();
    }
  },
};
