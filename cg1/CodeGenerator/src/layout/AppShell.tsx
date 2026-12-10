import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon, Logo } from '../components/ui/icons';
import type { IconName } from '../components/ui/icons';

export const applicationNavigation = [
  ['/app-tables', 'AppTables', 'listLayout'],
  ['/app-columns', 'AppColumns', 'columns'],
  ['/designer', 'Designer', 'layout'],
] as const;
const readTheme = (): 'light' | 'dark' => {
  try { return localStorage.getItem('smartoffice-cg-v2-theme') === 'dark' ? 'dark' : 'light'; }
  catch { return 'light'; }
};
export default function AppShell({ children, activePath, navigate }: {
  children: ReactNode; activePath?: string;
  navigate?: (path: string) => void;
}) {
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const toggle = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('smartoffice-cg-v2-theme', next); } catch { /* session theme remains available */ }
    setTheme(next);
  };
  const item = (path: string, label: string, icon: IconName) => <button key={path} type="button"
    disabled={!navigate} className={activePath?.startsWith(path) ? 'active' : ''}
    aria-current={activePath?.startsWith(path) ? 'page' : undefined} onClick={() => navigate?.(path)}><Icon name={icon}/>{label}</button>;
  return <div className="ws-app"><header className="topbar"><Logo/><div className="brand"><span className="brand-name">SmartOffice</span><span className="brand-sub">Code Generator V2</span></div><div className="grow"/>
    <button type="button" className="icon-mini" aria-label="Switch theme" onClick={toggle}><Icon name={theme === 'light' ? 'moon' : 'sun'}/></button>
  </header><div className="ws-shell"><nav className="ws-nav" aria-label="Application">
    <h2>Application</h2>{applicationNavigation.map(([path,label,icon]) => item(path,label,icon))}
  </nav>{children}</div></div>;
}
