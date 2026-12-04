import { createReducer, isAnyOf } from '@reduxjs/toolkit';
import { appApi } from '../data/api/appApi';
/** Serializable invalidation metadata, never another copy of API entities. */
export const dataChangesReducer = createReducer({ employees: 0, collections: 0 }, builder => {
  builder.addMatcher(isAnyOf(appApi.endpoints.updateEmployee.matchFulfilled, appApi.endpoints.createEmployee.matchFulfilled,
    appApi.endpoints.deleteEmployees.matchFulfilled), state => { state.employees++; });
  builder.addMatcher(isAnyOf(appApi.endpoints.saveCollection.matchFulfilled, appApi.endpoints.mutateOwnedCollection.matchFulfilled), state => { state.collections++; });
});
