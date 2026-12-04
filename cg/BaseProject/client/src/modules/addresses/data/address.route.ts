import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';
import { addressApi } from './address.queries';
export const addressRecords: ModuleRecordAdapter = {
  async ensure(environment, id) {
    const p = environment.store.dispatch(
      addressApi.endpoints.getAddress.initiate(Number(id), { subscribe: false }),
    );
    try {
      await p.unwrap();
    } finally {
      p.unsubscribe();
    }
  },
};
