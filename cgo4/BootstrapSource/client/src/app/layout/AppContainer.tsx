import { BsButtonControl } from 'my-bs-controls';
import '../styles/navigation-closure.css';
import { AppMobileNavigation } from './overlays/AppMobileNavigation';
import { AppKeyboardShortcuts } from './overlays/AppKeyboardShortcuts';
import { X } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Outlet } from 'react-router';
import { BsApplicationHost } from 'my-bs-controls';
import { useApplicationFrame, useWorkspaceCommands } from '../../framework/runtime/applicationUi';
import { workspaceByKey } from '../../framework/registry/workspaceRegistry';
import { defaultNavigation } from '../config/navigation';
import { AppTopNavBar } from './header/AppTopNavBar';
import { AppSidebar } from './sidebar/AppSidebar';
import { RouteStatus } from '../pages/system/RouteStatus';
import { AppOverlays } from './overlays/AppOverlays';
/** Shared chrome. Employee Add/Edit/Search are page-owned, never global popups. */
export function AppContainer(){
 const app=useApplicationFrame();const {navigateTo}=useWorkspaceCommands();
 const {sidebarExpanded,formPreferences,setFormPreferences,
   setNoticeDismissed,notify,workspace,setSidebarExpanded,noticeDismissed}=app;
 const navigateWorkspace=(id:string)=>{
  const destination=workspaceByKey(id);
  const parent=destination?.parentIds[0];
  if(parent===undefined)return;
  const page=destination?.sidebar?.entryPageId;
  if(page===undefined)void navigateTo(id,parent);
  else void navigateTo(id,parent,page,null);
 };
 const layout=(formPreferences.layout==='horizontal'&&formPreferences.labelCol!=='existing'?{
  '--app-user-label-ratio':formPreferences.labelCol/12,
  '--app-user-label-width':`${100*formPreferences.labelCol/12}%`,
  '--app-user-wide-label-width':`${(100*formPreferences.labelCol/12)*0.505}%`,
 }:{} ) as CSSProperties;
 return <BsApplicationHost className={`app-shell ${sidebarExpanded?'sidebar-expanded':''}`}
  attributes={{'data-app-form-layout':formPreferences.layout,'data-app-form-size':formPreferences.controlSize,
   'data-app-custom-label-width':formPreferences.labelCol!=='existing'?'true':'false'}}
  style={layout} inactive={!app.routeReady&&!app.routeError}
  header={<AppTopNavBar onHome={()=>navigateWorkspace(defaultNavigation.workspace)}
   formPreferences={formPreferences} setFormPreferences={setFormPreferences}
   setNoticeDismissed={setNoticeDismissed} notify={notify}/>} 
  sidebar={<AppSidebar workspace={workspace} onNavigate={navigateWorkspace}
   sidebarExpanded={sidebarExpanded} setSidebarExpanded={setSidebarExpanded}/>}
  page={app.routeReady?<Outlet/>:<RouteStatus error={app.routeError}
   onRetry={app.retryRoute} onList={()=>{void app.openRouteList();}}/>}
  overlays={<><AppOverlays/><AppMobileNavigation><AppSidebar workspace={workspace} onNavigate={navigateWorkspace} sidebarExpanded={true} mobile/></AppMobileNavigation><AppKeyboardShortcuts/></>}
  notice={!noticeDismissed&&<BsButtonControl variant="secondary" className="demo-hint" title="Dismiss demo tip" onClick={()=>setNoticeDismissed(true)}>
   <span>DEMO</span> Changes are saved using the page Save action <X size={13}/></BsButtonControl>}/>
}
