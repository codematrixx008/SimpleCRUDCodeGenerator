import { createContext, useContext, type ReactNode } from 'react';
import type { ModuleCrudRuntime } from './crudContracts';
const Context = createContext<ModuleCrudRuntime | null>(null);
export function ModuleCrudRuntimeProvider({ value, children }: { value: ModuleCrudRuntime; children: ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useModuleCrudRuntime(override?: ModuleCrudRuntime) {
  const runtime = useContext(Context);
  if (!runtime && !override) throw Error('ModuleCrudRuntimeProvider is required for an embedded CRUD module.');
  return override ?? runtime!;
}
