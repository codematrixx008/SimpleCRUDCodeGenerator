import { BsButtonControl } from 'my-bs-controls';
import { usePublishingAccess } from '../../../modules/notificationManagement/hooks/usePublishingAccess';
import { useUserManagementAccess } from '../../../modules/users/hooks/useUserManagementAccess';
import { useApplicationLogAccess } from '../../../modules/applicationLogs/hooks/useApplicationLogAccess';
import { useBsMessages } from 'my-bs-controls';
import { useLayoutEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { ChevronsRight } from 'lucide-react';
import { appWorkspaces } from '../../../framework/registry/workspaceRegistry';

interface Props {
  workspace: string; onNavigate: (workspace: string) => void;
  sidebarExpanded: boolean; setSidebarExpanded?: Dispatch<SetStateAction<boolean>>;
  mobile?: boolean;
}
export function AppSidebar({ workspace, onNavigate, sidebarExpanded, setSidebarExpanded, mobile = false }: Props) {
  const translate = useBsMessages();
  const logAccess = useApplicationLogAccess();
  const managementAccess = useUserManagementAccess();
  const publishingAccess = usePublishingAccess();
  const visibleWorkspaces = appWorkspaces.filter(item => (item.key !== 'notification-management' || publishingAccess) && item.sidebar?.visible !== false && (item.key !== 'application-logs' || logAccess) && (!['users','roles'].includes(item.key) || managementAccess));
  const menuRef = useRef<HTMLElement>(null);
  const visibleKeys = visibleWorkspaces.map(item => item.key).join('|');
  useLayoutEffect(() => {
    const menu = menuRef.current;
    const active = menu?.querySelector<HTMLElement>('.sidebar-link.active');
    if (!menu || !active) return;
    const bounds = menu.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.top < bounds.top) menu.scrollTop += item.top - bounds.top;
    else if (item.bottom > bounds.bottom) menu.scrollTop += item.bottom - bounds.bottom;
  }, [workspace, sidebarExpanded, visibleKeys]);
  return <aside ref={menuRef} className={`sidebar${mobile ? ' sidebar-mobile' : ''}`} aria-label={translate("MainNavigation", "Main navigation")}>
      {!mobile && setSidebarExpanded && <BsButtonControl variant="secondary" className="sidebar-expand" aria-expanded={sidebarExpanded} aria-label={sidebarExpanded ? translate('CollapseSidebar', 'Collapse sidebar') : translate('ExpandSidebar', 'Expand sidebar')} title={translate("ExpandCollapseNavigation", "Expand / collapse navigation")} onClick={() => setSidebarExpanded(previous => !previous)}><ChevronsRight size={22}/></BsButtonControl>}
      {visibleWorkspaces.map(({ key: id, label, labelKey, icon: Icon, color, sidebar }) => {
        const caption = translate(labelKey ?? ('text.' + label), label);
        return <BsButtonControl variant="secondary" key={id} className={`sidebar-link ${workspace === id ? 'active' : ''}`} aria-current={workspace === id ? 'page' : undefined} aria-label={caption} title={caption} onClick={() => { onNavigate(id); }}><Icon size={25} color={color} strokeWidth={sidebar?.iconStrokeWidth ?? 2.5}/><span>{caption}</span></BsButtonControl>;
      })}
    </aside>;
}
