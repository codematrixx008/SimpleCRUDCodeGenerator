import { cityApi } from './city.queries';
import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';

export const cityRecords: ModuleRecordAdapter = {
  async ensure(environment, id) {
    const query = environment.store.dispatch(
      cityApi.endpoints.getCity.initiate(Number(id), { subscribe: false }),
    );
    try {
      await query.unwrap();
    } finally {
      query.unsubscribe();
    }
  },
};
