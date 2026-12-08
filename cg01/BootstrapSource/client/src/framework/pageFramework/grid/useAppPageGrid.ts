import { useLayoutEffect, useRef } from 'react';
import { useBsPageContext } from 'my-bs-controls';
import type { BsEnterpriseColumnInput, BsGridToolbarCapabilities } from 'my-bs-controls/enterprise-grid';
import type { AppListCommands } from '../../entityRuntime/commands/moduleCommands';
import { useAppServices } from '../../runtime/FrameworkServicesProvider';

/** Use the same shell grid ref/state and top toolbar on List or grid-backed Detail pages. */
export function useAppPageGrid(columns: BsEnterpriseColumnInput<any>[], refresh?: () => void, actions?: Partial<AppListCommands>, capabilities?: BsGridToolbarCapabilities) {
  const { scopeKey } = useBsPageContext();
  const services = useAppServices();
  const register = services.registerPageGrid;
  // The page owns its CRUD callbacks; the shell receives stable proxies so
  // registering the page toolbar never creates a render/effect loop.
  const actionRef = useRef(actions);
  actionRef.current = actions;
  const hasActions = Boolean(actions);
  useLayoutEffect(() => register?.(scopeKey, columns, refresh, hasActions ? {
    ...(actions?.add ? { add: () => actionRef.current?.add?.() } : {}),
    ...(actions?.edit ? { edit: (id: string) => actionRef.current?.edit?.(id) } : {}),
    ...(actions?.delete ? { delete: (ids: string[]) => actionRef.current?.delete?.(ids) } : {}),
    ...(actions?.chooseColumns ? {chooseColumns: () => actionRef.current?.chooseColumns?.()} : {}),
  } : undefined, capabilities), [register, scopeKey, columns, refresh, hasActions, Boolean(actions?.add), Boolean(actions?.edit), Boolean(actions?.delete), Boolean(actions?.chooseColumns), capabilities]);
  return services;
}
