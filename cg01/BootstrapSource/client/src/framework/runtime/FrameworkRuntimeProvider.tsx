import { createContext, useContext, type ReactNode } from 'react';
import type { ApplicationRuntime } from './useApplicationRuntime';
const Context = createContext<ApplicationRuntime | null>(null);
export function FrameworkRuntimeProvider({ value, children }: { value: ApplicationRuntime; children: ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useFrameworkRuntime() {
  const value = useContext(Context);
  if (!value) throw Error('FrameworkRuntimeProvider is required.');
  return value;
}
