import { useCallback, useState } from 'react';
import type { BsEnterpriseColumnConfig, BsEnterpriseColumnInput, BsGridToolbarCapabilities } from 'my-bs-controls/enterprise-grid';
import type { AppListCommands } from '../../entityRuntime/commands/moduleCommands';

/** Application bridge: the active leaf publishes schema; engine stays in the library. */
export function useActivePageGrid(activeKey: string, fallback: BsEnterpriseColumnConfig[]) {
  const [entry, setEntry] = useState<{ key: string; token: symbol; columns: BsEnterpriseColumnInput<any>[]; refresh?: () => void; actions?: Partial<AppListCommands>; capabilities?: BsGridToolbarCapabilities }>();
  const registerPageGrid = useCallback((key: string, columns: BsEnterpriseColumnInput<any>[], refresh?: () => void, actions?: Partial<AppListCommands>, capabilities?: BsGridToolbarCapabilities) => {
    const token = Symbol(key);
    setEntry({ key, token, columns, refresh, actions, capabilities });
    return () => setEntry(old => old?.token === token ? undefined : old);
  }, []);
  return { registerPageGrid, active: entry?.key === activeKey, columns: entry?.key === activeKey ? entry.columns : fallback,
    refresh: entry?.key === activeKey ? entry.refresh : undefined,
    actions: entry?.key === activeKey ? entry.actions : undefined,
    capabilities: entry?.key === activeKey ? entry.capabilities : undefined };
}
