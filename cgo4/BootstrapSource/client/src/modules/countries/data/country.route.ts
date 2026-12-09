import { countryApi } from './country.queries';
import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';

export const countryRecords: ModuleRecordAdapter = {
  async ensure(environment, id) {
    const query = environment.store.dispatch(
      countryApi.endpoints.getCountry.initiate(Number(id), { subscribe: false }),
    );
    try {
      await query.unwrap();
    } finally {
      query.unsubscribe();
    }
  },
};
