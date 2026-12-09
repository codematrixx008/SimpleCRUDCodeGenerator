import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionId, bsStandardAction, useBsPageActions, useBsPageHeader } from 'my-bs-controls';
import type { BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import { normalizeApiFailure } from '../../../framework/data/api/apiFailure';
import { useAppPageGrid } from '../../../framework/pageFramework/grid/useAppPageGrid';
import { useFrameworkRuntime } from '../../../framework/runtime/FrameworkRuntimeProvider';
import { useCustomSearch } from '../../../framework/search/custom/useCustomSearch';
import type { CustomSearchContext } from '../../../framework/search/custom/customSearch.types';
import { getAccountSessionRevision } from '../../../framework/userContext/accountSession';
import { applicationLogService, defaultLogFilters } from '../data/applicationLog.service';
import { toLogFilters } from '../search/applicationLogSearchForm1.config';
import type { LogFilters } from '../model/ApplicationLogModel';

import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { APPLICATION_LOG_IDS as ID } from '../ids';

interface Snapshot {
  scope: string;
  selection: string;
  context: CustomSearchContext;
}

// Keep only protected query context in memory, never diagnostic rows or details.
let remembered: Snapshot | undefined;
let rejected: { scope: string; token: string } | undefined;

function readContext(serialized?: string): CustomSearchContext | undefined {
  try {
    const context = JSON.parse(serialized ?? 'null') as CustomSearchContext | null;
    if (context && typeof context.contextIds?.logQuery === 'string' && Date.parse(context.expiresUtc) > Date.now()) return context;
  } catch { /* Invalid or expired context must be renewed. */ }
  return undefined;
}

export function useApplicationLogsListPage() {
  useBsPageHeader();
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  const open = useCallback((id: string) => {
    void navigateWithinWorkspace(ID.applicationLogs, ID.detail, id);
  }, [navigateWithinWorkspace]);
  const app = useFrameworkRuntime();
  const custom = useCustomSearch(app);
  const scope = custom.pageKey;
  const stored = custom.applied ? custom.search.applied[scope] : undefined;
  const selection = stored ? JSON.stringify([stored.appliedAt, stored.criteria.contextJson]) : '';
  const draft = custom.applied?.draft;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [snapshot, setSnapshot] = useState<Snapshot | undefined>(() => remembered?.scope === scope && readContext(JSON.stringify(remembered.context)) ? remembered : undefined);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
  const pending = useRef<AbortController>();
  const chooser = useRef<() => void>();
  const registerChooser = useCallback((open: () => void) => { chooser.current = open; }, []);
  const refreshRef = useRef<() => void>(() => {});
  const refresh = useCallback(() => refreshRef.current(), []);
  const grid = useAppPageGrid(columns, refresh, {
    chooseColumns: () => chooser.current?.(),
  });
  const gridRef = grid.gridRef;
  const currentScope = useRef({ scope, selection });
  currentScope.current = { scope, selection };

  const apply = useCallback(async (filters: LogFilters, key: string, selected: string, resetPage: boolean) => {
    pending.current?.abort();
    if (!key) return;
    const request = new AbortController();
    const revision = getAccountSessionRevision();
    pending.current = request;
    const current = () => !request.signal.aborted && revision === getAccountSessionRevision() && currentScope.current.scope === key && currentScope.current.selection === selected;
    setBusy(true);
    setError(null);
    try {
      const result = await applicationLogService.apply(filters, request.signal);
      if (!current()) return;
      // Explicit Refresh renews the authorized token for the same committed query.
      // A new committed search has its own viewport scope and starts at the top.
      if (resetPage) gridRef.current?.setState({ selectedRowIds: [] });
      const next = { scope: key, selection: selected, context: { contextIds: { logQuery: result.token }, expiresUtc: result.expiresUtc } };
      remembered = next;
      rejected = undefined;
      setSnapshot(next);
    } catch (issue) {
      if (!current()) return;
      const status = normalizeApiFailure(issue).status;
      if (status === 401 || status === 403) {
        const token = remembered?.scope === key ? remembered.context.contextIds.logQuery : undefined;
        if (token) rejected = { scope: key, token };
        remembered = undefined;
        setSnapshot(undefined);
      }
      setError(issue);
    } finally {
      if (current()) setBusy(false);
    }
  }, [gridRef]);

  const refreshCurrent = useCallback(() => {
    void apply(draftRef.current ? toLogFilters(draftRef.current) : defaultLogFilters(), scope, selection, true);
  }, [apply, scope, selection]);
  refreshRef.current = refreshCurrent;

  useEffect(() => {
    pending.current?.abort();
    setBusy(false);
    setError(null);
    const cached = remembered?.scope === scope && remembered.selection === selection ? remembered : undefined;
    const context = readContext(cached ? JSON.stringify(cached.context) : stored?.criteria.contextJson);
    if (rejected?.scope !== scope) rejected = undefined;
    if (scope && context && context.contextIds.logQuery !== rejected?.token) {
      const next = { scope, selection, context };
      remembered = next;
      setSnapshot(next);
    } else {
      if (remembered?.scope !== scope) {
        remembered = undefined;
        setSnapshot(undefined);
      }
      void apply(draftRef.current ? toLogFilters(draftRef.current) : defaultLogFilters(), scope, selection, false);
    }
    return () => pending.current?.abort();
    // A committed search or clear changes the selection; edits in the dialog do not.
  }, [scope, selection, apply]);

  const onAccessFailure = useCallback((issue: unknown) => {
    const failure = normalizeApiFailure(issue);
    if (failure.status === 401 || failure.status === 403 || failure.code === 'LOG_QUERY_EXPIRED') {
      // Never restore a rejected token on returning from Detail. Retry obtains a fresh context.
      pending.current?.abort();
      const token = remembered?.scope === scope ? remembered.context.contextIds.logQuery : undefined;
      if (token) rejected = { scope, token };
      remembered = undefined;
      setSnapshot(undefined);
      setBusy(false);
      setError(issue);
    }
  }, [scope]);

  const context = scope && snapshot?.scope === scope ? snapshot.context : undefined;
  const selected = grid.gridState?.selectedRowIds ?? [];
  useBsPageActions([
    bsStandardAction(ActionId.Detail, {
      disabled: !context || busy || selected.length !== 1,
      onClick: () => { if (context && !busy && selected.length === 1) open(selected[0]); },
    }),
  ]);
  return { open, viewportQueryKey: JSON.stringify([scope, stored?.appliedAt ?? null]), token: context?.contextIds.logQuery, busy, error, refresh: refreshCurrent, onAccessFailure,
    gridRef, gridState: grid.gridState ?? undefined, onGridStateChange: grid.onGridStateChange, setColumns, registerChooser };
}
