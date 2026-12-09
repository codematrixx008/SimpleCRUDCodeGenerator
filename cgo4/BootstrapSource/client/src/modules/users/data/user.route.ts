import { userApi } from './user.queries';
import type { ModuleRecordAdapter } from '../../../framework/registry/moduleTypes';

export const userRecords: ModuleRecordAdapter = {
  async ensure(environment, id) {
    const query = environment.store.dispatch(
      userApi.endpoints.getUser.initiate(Number(id), { subscribe: false }),
    );
    try {
      await query.unwrap();
    } finally {
      query.unsubscribe();
    }
  },
};
