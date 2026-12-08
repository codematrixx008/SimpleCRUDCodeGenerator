import WorkspaceBootstrapPage from './WorkspaceBootstrapPage';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { workspaceApi } from '../api/workspaceApi';
import type { WorkspaceContext } from '../models/generation/Workspace';
import { useNavigationGuard } from './NavigationGuard';
import WorkspaceShell from './WorkspaceShell';
import WorkspaceConfigurationPage from './WorkspaceConfigurationPage';
import { getApiFailure } from '../util/httpClient';

interface WorkspaceSession {
  active: WorkspaceContext | null;
  configure: () => void;
  refresh: () => Promise<void>;
}

const Context = createContext<WorkspaceSession>({
  active: null,
  configure: () => {},
  refresh: async () => {},
});
export const useWorkspaceSession = () => useContext(Context);

export function WorkspaceSessionProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<WorkspaceContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [configuring, setConfiguring] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const activeRef = useRef(active);
  activeRef.current = active;
  const guard = useNavigationGuard();

  useEffect(() => {
    let mounted = true;
    workspaceApi.localStatus()
      .then((status) => {
        if (mounted) { setActive(status.activeWorkspace); setRestoreError(status.restoreError ?? ''); }
      })
      .catch((e: unknown) => {
        if (mounted) { setActive(null); setRestoreError(getApiFailure(e).message); }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const select = (workspace: WorkspaceContext) => {
    if (workspace.mode === 'GenerationOnly') window.history.replaceState(null, '', '#/designer');
    activeRef.current = workspace;
    setActive(workspace);
    setConfiguring(false);
    setRestoreError('');
  };
  return (
    <Context.Provider
      value={{
        active,
        configure: () => guard.proceed(() => setConfiguring(true)),
        refresh: async () => {
          const previous = activeRef.current;
          if (!previous) return;
          const id = previous.workspaceId;
          const next = await workspaceApi.get(id);
          if (activeRef.current === previous) {
            if (previous.mode === 'New' && next.mode === 'Existing') window.history.replaceState(null, '', '#/app-tables');
            activeRef.current = next; setActive(next);
          }
        },
      }}
    >
      {loading ? (
        <WorkspaceShell setup="loading"><main className="ws-content" role="status">Loading workspace…</main></WorkspaceShell>
      ) : !active || configuring ? (
        <WorkspaceShell setup="configure"><WorkspaceConfigurationPage
          initialError={restoreError}
          onSelect={select}
          onCancel={active ? () => setConfiguring(false) : undefined}
        /></WorkspaceShell>
      ) : (
        <div key={active.workspaceId}>
          {active.mode === 'New' ? <WorkspaceBootstrapPage /> : children}
        </div>
      )}
    </Context.Provider>
  );
}
