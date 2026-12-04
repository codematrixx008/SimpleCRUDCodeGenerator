import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';
import { phoneApi } from './phone.queries';
export const phoneRecords: ModuleRecordAdapter = {
  async ensure(environment, id) {
    const promise = environment.store.dispatch(
      phoneApi.endpoints.getPhone.initiate(Number(id), { subscribe: false }),
    );
    try {
      await promise.unwrap();
    } finally {
      promise.unsubscribe();
    }
  },
};
