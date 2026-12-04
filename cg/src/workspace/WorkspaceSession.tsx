import WorkspaceBootstrapPage from './WorkspaceBootstrapPage';
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { workspaceApi } from '../api/workspaceApi';
import type { WorkspaceContext } from '../models/generation/Workspace';
import { useNavigationGuard } from './NavigationGuard';
import WorkspaceConfigurationPage from './WorkspaceConfigurationPage';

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
  const guard = useNavigationGuard();

  useEffect(() => {
    let mounted = true;
    const load = workspaceApi.localStatus().then((status) => status.activeWorkspace);
    load
      .then((workspace) => {
        if (mounted) setActive(workspace);
      })
      .catch(() => {
        if (mounted) setActive(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const select = (workspace: WorkspaceContext) => {
    setActive(workspace);
    setConfiguring(false);
  };
  return (
    <Context.Provider
      value={{
        active,
        configure: () => guard.proceed(() => setConfiguring(true)),
        refresh: async () => {
          if (active) setActive(await workspaceApi.get(active.workspaceId));
        },
      }}
    >
      {loading ? (
        <main className="metadata-bootstrap" role="status">
          Loading workspace…
        </main>
      ) : !active || configuring ? (
        <WorkspaceConfigurationPage
          onSelect={select}
          onCancel={active ? () => setConfiguring(false) : undefined}
        />
      ) : (
        <div key={active.workspaceId}>
          {active.mode === 'New' ? <WorkspaceBootstrapPage /> : children}
        </div>
      )}
    </Context.Provider>
  );
}
