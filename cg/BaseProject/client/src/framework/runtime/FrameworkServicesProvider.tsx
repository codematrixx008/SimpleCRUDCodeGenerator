import type { BsNotify } from 'my-bs-controls';
import { createContext, useContext, type ReactNode, type RefObject } from 'react';
import type { BsTabId } from 'my-bs-controls';
import type { BsEnterpriseGridApi, BsEnterpriseGridRow, BsEnterpriseGridState, BsGridStateChangeMeta, BsGridToolbarCapabilities } from 'my-bs-controls/enterprise-grid';
import type { AppDataContext } from '../data/api/contracts';
import type { AppListCommands } from '../entityRuntime/commands/moduleCommands';
import type { CollectionCommands } from '../entityRuntime/collections/actions/createCollectionCommands';

export interface AppServices {
  /** Optional for existing consumers; injected by the current workspace host. */
  moduleContext?: import('../registry/moduleTypes').ModuleContextView;
  listCommandsFor: (module: import('../registry/moduleTypes').AppModuleDefinition) => import('../entityRuntime/commands/moduleCommands').AppListCommands;
  notify: BsNotify;
  collections: CollectionCommands;
  openPage: (target: {
    /** Explicit destination for global actions; omitted for workspace-local actions. */
    workspace?: string;
    parentId: BsTabId;
    childId: BsTabId;
    recordId?: string | null;
  }) => Promise<boolean>;
  switchDataContext?: (context: AppDataContext) => Promise<boolean>;
  gridRef: RefObject<BsEnterpriseGridApi<BsEnterpriseGridRow>>;
  gridState: BsEnterpriseGridState | null;
  onGridStateChange: (state: BsEnterpriseGridState, meta?: BsGridStateChangeMeta) => void;
  registerPageGrid?: (scopeKey: string, columns: import('my-bs-controls/enterprise-grid').BsEnterpriseColumnInput<any>[], refresh?: () => void, actions?: Partial<AppListCommands>, capabilities?: BsGridToolbarCapabilities) => () => void;
}
const Context = createContext<AppServices | null>(null);
export function AppServicesProvider({
  value,
  children,
}: {
  value: AppServices;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAppServices() {
  const services = useContext(Context);
  if (!services) throw new Error('AppServicesProvider is required.');
  return services;
}
