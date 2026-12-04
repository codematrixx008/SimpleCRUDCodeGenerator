import { useEffect, useState, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { setupListeners } from '@reduxjs/toolkit/query';
import type { AppStore } from './store';
/** One host-owned store, bootstrapped from the hydrated local repository. Adds no DOM. */
export function FrameworkStoreProvider({ children, createStore }: { children: ReactNode; createStore: () => AppStore }) {
  const [store] = useState(createStore);
  useEffect(() => setupListeners(store.dispatch), [store]);
  return <Provider store={store}>{children}</Provider>;
}
