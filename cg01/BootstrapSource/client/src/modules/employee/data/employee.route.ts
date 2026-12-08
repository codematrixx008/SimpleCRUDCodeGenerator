import { employeeApi } from './employee.queries';
import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';
/** Preload only selected record for ID-based Detail navigation and direct links. */
export const employeeRecords: ModuleRecordAdapter = {
  async ensure(environment, id) {
    const record = environment.store.dispatch(
      employeeApi.endpoints.getEmployee.initiate(Number(id), { subscribe: false }),
    );
    try {
      await record.unwrap();
    } finally {
      record.unsubscribe();
    }
  },
};
