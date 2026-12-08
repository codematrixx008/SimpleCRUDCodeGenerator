import { createContext, useContext, type ReactNode } from 'react';
import type { WorkspaceModel } from './hooks/useWorkspace';
const Context = createContext<WorkspaceModel | null>(null);
export function WorkspaceProvider({ value, children }: { value: WorkspaceModel; children: ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useWorkspaceModel() {
  const value = useContext(Context);
  if (!value) throw Error('WorkspaceProvider is required.');
  return value;
}
