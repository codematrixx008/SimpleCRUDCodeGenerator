import { setAppContextLinksReader } from './context/appContextState';
import { registerModuleColumns } from '../registry/moduleGridRegistry';
import type { BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { RemoteAppRepository } from './repositories/RemoteAppRepository';
import { useAppSelector, useAppStore } from '../state/hooks';
import { appApi } from './api/appApi';
import { useBsPendingPage } from 'my-bs-controls';
import { collectionById, registeredModules } from '../registry/moduleRegistry';
import { pageResources } from '../registry/pageResources';
import type { GenericRecord, StoreState } from './appData.types';
import type { ModuleDataEnvironment } from '../registry/moduleTypes';
const columnLoads = new Map<number, Promise<void>>();
export async function ensureColumns(id: number) {
  const collection = collectionById(id);
  if (!collection) throw new Error(`Unknown collection ID: ${id}`);
  let task = columnLoads.get(id);
  if (!task) {
    task = collection
      .loadColumns()
      .then((payload) => {
        if (!Array.isArray(payload.default)) throw new Error('Collection columns must be an array');
        const ids = payload.default.map(column => (column as BsEnterpriseColumnConfig).id);
        if (ids.some(id => typeof id !== 'string' || !id.trim()) || new Set(ids).size !== ids.length)
          throw new Error('Collection columns require unique stable IDs');
        registerModuleColumns(collection.key, payload.default as BsEnterpriseColumnConfig[]);
      })
      .catch((error) => {
        columnLoads.delete(id);
        throw error;
      });
    columnLoads.set(id, task);
  }
  await task;
}
export type AppData = readonly [StoreState, Dispatch<SetStateAction<StoreState>>];
const DataContext = createContext<AppData | null>(null);
const RepositoryContext = createContext<RemoteAppRepository | null>(null);
export interface AppDataAccess {
  getState: () => StoreState;
  ensureCollection: (id: number) => Promise<GenericRecord[]>;
}
const DataAccessContext = createContext<AppDataAccess | null>(null);
export function FrameworkDataProvider({ children }: { children: ReactNode }) {
  const store = useAppStore(),
    context = useAppSelector((state) => state.dataContext),
    navigation = useAppSelector((state) => state.navigation.current);
  useAppSelector((state) => state.appApi.queries);
  const contextLinks = appApi.endpoints.getContextLinks.select(context.scopeKey)(store.getState()).data;
  const repository = useMemo(
    () => new RemoteAppRepository(store, context.scopeKey),
    [store, context.scopeKey, context.baseUrl],
  );
  useSyncExternalStore(repository.subscribe, repository.snapshot, repository.snapshot);
  const access: AppDataAccess = {
    getState: () => repository.view(),
    ensureCollection: async (moduleId) => {
      await ensureColumns(moduleId);
      const request = store.dispatch(
        appApi.endpoints.getCollection.initiate(
          { scopeKey: context.scopeKey, moduleId },
          { subscribe: false },
        ),
      );
      try {
        return await request.unwrap();
      } finally {
        request.unsubscribe();
      }
    },
  };
  setAppContextLinksReader(() => contextLinks);
  const resources = pageResources(navigation),
    resourceKey = JSON.stringify({ resources, navigation });
  // Active resources stay subscribed; unopened modules never start a query. No all-modules bootstrap.
  useEffect(() => {
    const cleanups: Array<() => void> = [];
    let active = true;
    const activeModule = registeredModules.find((module) => module.id === navigation.parentId);
    const activeLeaf = activeModule?.children.find((leaf) => leaf.id === navigation.childId);
    for (const moduleId of resources.collections) {
      // Paged collection List pages must never prefetch the full /modules/:id payload.
      // Detail pages continue loading their master collection for existing single-save/CRUD flows.
      if (context.gridMode.startsWith('server-') && activeLeaf?.kind === 'list' &&
          activeModule?.collection?.id === moduleId) continue;
      const query = store.dispatch(
        appApi.endpoints.getCollection.initiate(
          { scopeKey: context.scopeKey, moduleId },
          { subscriptionOptions: { refetchOnFocus: true, refetchOnReconnect: true } },
        ),
      );
      cleanups.push(() => query.unsubscribe());
    }
    const environment: ModuleDataEnvironment = {
      source: 'server',
      target: navigation,
      scopeKey: context.scopeKey,
      store,
      localData: access.getState,
      ensureCollection: access.ensureCollection,
    };
    for (const record of resources.records) {
      const module = registeredModules.find((module) => module.id === record.moduleId);
      void module
        ?.loadRecords?.()
        .then((adapter) => {
          if (!active) return;
          const cleanup = adapter.subscribe?.(environment, record.id);
          if (cleanup) cleanups.push(cleanup);
        })
        .catch(() => undefined);
    }
    const page = registeredModules
      .find((module) => module.id === navigation.parentId)
      ?.children.find((page) => page.id === navigation.childId);
    void page
      ?.loadData?.()
      .then((loader) => {
        if (active) {
          const cleanup = loader.subscribe?.(environment);
          if (cleanup) cleanups.push(cleanup);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [store, context.scopeKey, context.baseUrl, resourceKey]);
  useBsPendingPage(
    '__remote_writes__',
    {
      isDirty: () => repository.dirty,
      save: () => repository.flush(),
      discard: () => repository.discard(),
    },
    true,
  );
  const setter = ((update: SetStateAction<StoreState>) => repository.setState(update)) as Dispatch<
    SetStateAction<StoreState>
  >;
  return (
    <RepositoryContext.Provider value={repository}>
      <DataAccessContext.Provider value={access}>
        <DataContext.Provider value={[repository.view(), setter]}>{children}</DataContext.Provider>
      </DataAccessContext.Provider>
    </RepositoryContext.Provider>
  );
}

export function useAppData() {
  const data = useContext(DataContext);
  if (!data) throw new Error('AppDataProvider is required.');
  return data;
}
export function useAppDataAccess() {
  const access = useContext(DataAccessContext);
  if (!access) throw new Error('AppDataProvider is required.');
  return access;
}
export function useAppRepository() {
  return useContext(RepositoryContext);
}
