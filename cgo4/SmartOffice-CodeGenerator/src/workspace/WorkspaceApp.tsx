import { WorkspaceSessionProvider, useWorkspaceSession } from './WorkspaceSession';
import { useEffect, useMemo, useRef, useState } from 'react';
import DesignerApp from '../App';
import WorkspaceShell from './WorkspaceShell';
import { getDesignerSchema, loadMetadataCatalog } from '../services/metadataService';
import type { MetadataCatalog } from '../services/metadataService';
import { getApiFailure } from '../util/httpClient';
import { ColumnsPage, TableDetail, TablesList } from '../metadata/MetadataPages';
import { NavigationGuardProvider, useNavigationGuard } from './NavigationGuard';

const defaultRoute = '/app-tables';
const readRoute = () => window.location.hash.slice(1) || defaultRoute;

function Workspace() {
  const session = useWorkspaceSession();
  const [route, setRoute] = useState(readRoute);
  const activeRoute = useRef(route);
  const lastWorkspace = useRef(defaultRoute);
  const [catalog, setCatalog] = useState<MetadataCatalog | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const guard = useNavigationGuard();
  const guardRef = useRef(guard);
  guardRef.current = guard;
  const indexRef = useRef<number>(0);
  const restoring = useRef<{ target: string; index: number } | null>(null);
  const bypass = useRef<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    loadMetadataCatalog(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setCatalog(result);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(getApiFailure(failure).message);
      });
    return () => controller.abort();
  }, [attempt]);

  const commitRoute = (target: string, push = true) => {
    if (target === activeRoute.current) return;
    if (activeRoute.current !== '/designer') lastWorkspace.current = activeRoute.current;
    activeRoute.current = target;
    if (push) {
      indexRef.current += 1;
      window.history.pushState({ cgIndex: indexRef.current }, '', `#${target}`);
    }
    setRoute(target);
  };
  const navigate = (target: string) => {
    if (target !== activeRoute.current) guard.proceed(() => commitRoute(target));
  };
  useEffect(() => {
    const initialIndex = window.history.state?.cgIndex;
    indexRef.current = Number.isInteger(initialIndex) ? initialIndex : 0;
    window.history.replaceState({ cgIndex: indexRef.current }, '', `#${activeRoute.current}`);
    const onHistory = () => {
      const target = readRoute();
      const stateIndex = window.history.state?.cgIndex;
      const targetIndex = Number.isInteger(stateIndex) ? stateIndex : indexRef.current + 1;
      if (!Number.isInteger(stateIndex))
        window.history.replaceState({ cgIndex: targetIndex }, '', `#${target}`);
      if (restoring.current) {
        if (targetIndex !== indexRef.current) return;
        const destination = restoring.current;
        restoring.current = null;
        guardRef.current.proceed(() => {
          bypass.current = destination.index;
          window.history.go(destination.index - indexRef.current);
        });
        return;
      }
      if (targetIndex === indexRef.current && target === activeRoute.current) return;
      if (bypass.current === targetIndex || !guardRef.current.isBlocked()) {
        bypass.current = null;
        indexRef.current = targetIndex;
        commitRoute(target, false);
        return;
      }
      const delta = indexRef.current - targetIndex;
      if (delta === 0) {
        // A manually replaced hash has no distinct history entry.
        window.history.replaceState({ cgIndex: indexRef.current }, '', `#${activeRoute.current}`);
        guardRef.current.proceed(() => commitRoute(target));
        return;
      }
      restoring.current = { target, index: targetIndex };
      window.history.go(delta);
    };
    window.addEventListener('popstate', onHistory);
    return () => window.removeEventListener('popstate', onHistory);
  }, []);
  const designer = useMemo(() => {
    if (!catalog) return null;
    try {
      return { tables: getDesignerSchema(catalog), error: '' };
    } catch (failure) {
      return {
        tables: null,
        error:
          failure instanceof Error ? failure.message : 'Designer metadata could not be loaded.',
      };
    }
  }, [catalog]);

  if (!catalog)
    return (
      <WorkspaceShell projectName={session.active?.mode === 'GenerationOnly' ? `${session.active.name} · Generation Only` : session.active?.name} configure={session.configure}>
      <main className="ws-content" aria-busy={!error}>
        <h2>SmartOffice Code Generator</h2>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="btn primary" onClick={() => setAttempt((value) => value + 1)}>
              Retry
            </button>
            <button className="btn" onClick={session.configure}>Switch Workspace</button>
          </>
        ) : (
          <p role="status">Loading metadata…</p>
        )}
      </main>
      </WorkspaceShell>
    );
  if (route === '/designer' && designer?.tables)
    return (
      <DesignerApp
        key={session.active?.workspaceId ?? 'default'}
        tables={designer.tables}
        metadataCatalog={catalog}
        onMetadataCatalogChange={setCatalog}
        workspaceId={session.active?.workspaceId ?? 'default'}
        onBackToWorkspace={() => navigate(lastWorkspace.current)}
      />
    );

  const [path, query = ''] = route.split('?');
  const queryId = Number(new URLSearchParams(query).get('tableId'));
  const parts = path.split('/');
  const columnId =
    path.startsWith('/app-columns/') && parts[2] !== 'new' ? Number(parts[2]) : undefined;
  const column = catalog.columns.find((item) => item.columnId === columnId);
  const selectedTable =
    catalog.tables.find((item) => item.tableId === (column?.tableId ?? queryId)) ??
    (queryId || columnId !== undefined ? undefined : catalog.tables[0]);
  const table = catalog.tables.find((item) => item.tableId === Number(parts[2]));
  const refresh = (update: (current: MetadataCatalog) => MetadataCatalog) =>
    setCatalog((current) => (current ? update(current) : current));
  const notFound = (
    <p role="alert" className="ws-error">
      Record not found.
    </p>
  );
  return (
    <WorkspaceShell projectName={session.active?.mode === 'GenerationOnly' ? `${session.active.name} · Generation Only` : session.active?.name} configure={session.configure} activePath={path} navigate={navigate}>
        <main className="ws-content" key={route}>
          {path === '/app-tables' ? (
            <TablesList catalog={catalog} navigate={navigate} />
          ) : path === '/app-tables/new' || (path.startsWith('/app-tables/') && table) ? (
            <TableDetail table={table} catalog={catalog} navigate={navigate} refresh={refresh} />
          ) : path.startsWith('/app-columns') &&
            selectedTable &&
            (columnId === undefined || column) ? (
            <ColumnsPage
              table={selectedTable}
              columnId={columnId}
              isNew={parts[2] === 'new'}
              catalog={catalog}
              navigate={navigate}
              refresh={refresh}
            />
          ) : path === '/designer' ? (
            <p role="alert" className="ws-error">
              {designer?.error}
            </p>
          ) : (
            notFound
          )}
        </main>
    </WorkspaceShell>
  );
}

export default function WorkspaceApp() {
  return (
    <NavigationGuardProvider>
      <WorkspaceSessionProvider>
        <Workspace />
      </WorkspaceSessionProvider>
    </NavigationGuardProvider>
  );
}
