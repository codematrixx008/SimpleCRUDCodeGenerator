import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { useSyncExternalStore } from 'react';
import { createNavigationState, commitNavigationState, type BsSubscribedNavigationBinding, type BsNavigationSnapshot, type BsNavigationState } from '../../core';
/** Host supplies its registry-derived defaults. No Contact names or global store. */
export function createNavigationSlice<R extends string | number = string>(initial: BsNavigationSnapshot<R>) {
  return createSlice({ name: 'navigation', initialState: createNavigationState(initial), reducers: {
    commitApproved: (state, action: PayloadAction<BsNavigationSnapshot<R>>) =>
      commitNavigationState(state as BsNavigationState<R>, action.payload),
  } });
}
/** Adapter consumes an existing host store; it never mounts another Provider. */
export function createReduxNavigationBinding<S, T, A>(store: { getState(): S; dispatch(action: A): unknown; subscribe(listener: () => void): () => void },
  select: (state: S) => T, action: (target: T) => A): BsSubscribedNavigationBinding<T> {
  return { getSnapshot: () => select(store.getState()), subscribe: listener => store.subscribe(listener),
    commitApproved: target => { store.dispatch(action(target)); } };
}
/** The host creates and memoizes its binding; no nested Redux Provider is added. */
export function useBsReduxNavigation<T>(binding: BsSubscribedNavigationBinding<T>): T {
  return useSyncExternalStore(binding.subscribe, binding.getSnapshot, binding.getSnapshot);
}
/** Serializable views only. API entities/drafts never belong in this reducer. */
export function createGridPreferencesSlice<V>() {
  return createSlice({ name: 'gridViews', initialState: {} as Record<string,V>, reducers: {
    setGridView: (state, action: PayloadAction<{key:string;view:V}>) => ({...state,[action.payload.key]:action.payload.view}) as Record<string,V>,
    replaceGridViews: (_state, action: PayloadAction<Record<string,V>>) => action.payload,
  } });
}
