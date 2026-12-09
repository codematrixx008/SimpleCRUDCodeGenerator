import { stateApi } from './state.queries';
import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';

export const stateRecords: ModuleRecordAdapter = {
  async ensure(environment, id) {
    const query = environment.store.dispatch(
      stateApi.endpoints.getState.initiate(Number(id), { subscribe: false }),
    );
    try {
      await query.unwrap();
    } finally {
      query.unsubscribe();
    }
  },
};
