import { createStore, type StoreApi } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { createNavigationState, commitNavigationState, type BsNavigationSnapshot, type BsNavigationState, type BsSubscribedNavigationBinding } from '../../core';

export interface BsZustandNavigationState<R extends string | number = string> extends BsNavigationState<R> {
  commitApproved(target: BsNavigationSnapshot<R>): void;
}
/** New vanilla store per invocation. The host owns its lifetime and Provider. */
export function createZustandNavigationStore<R extends string | number = string>(initial: BsNavigationSnapshot<R>) {
  return createStore<BsZustandNavigationState<R>>()((set) => ({
    ...createNavigationState(initial),
    commitApproved: target => set(state => commitNavigationState(state, target)),
  }));
}
export function createZustandNavigationBinding<R extends string | number>(store: StoreApi<BsZustandNavigationState<R>>): BsSubscribedNavigationBinding<BsNavigationSnapshot<R>> {
  return { getSnapshot: () => store.getState().current, subscribe: listener => store.subscribe(listener),
    commitApproved: target => store.getState().commitApproved(target) };
}
export function useBsZustandNavigation<R extends string | number>(store: StoreApi<BsZustandNavigationState<R>>): BsNavigationSnapshot<R> {
  return useStore(store, state => state.current);
}
export interface BsZustandGridPreferences<V> {
  views: Record<string,V>;
  setGridView(input: {key:string;view:V}): void;
  replaceGridViews(views: Record<string,V>): void;
}
export function createZustandGridPreferencesStore<V>(initial: Record<string,V> = {}) {
  return createStore<BsZustandGridPreferences<V>>()((set) => ({
    views: {...initial},
    setGridView: ({key,view}) => set(state => ({views:{...state.views,[key]:view}})),
    replaceGridViews: views => set({views:{...views}}),
  }));
}
