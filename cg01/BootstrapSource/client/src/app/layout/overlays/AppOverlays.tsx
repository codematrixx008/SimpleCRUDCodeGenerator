import { AppConfirmationHost, useAppConfirmationPending } from '../../../framework/feedback/appConfirmation';
import '../../connectivity/ApiConnectivityWarning.css';
import { ApiConnectivityWarning } from '../../connectivity/ApiConnectivityWarning';
import { MandatoryNotification } from '../../notifications/MandatoryNotification';
import { useNotifications } from '../../notifications/NotificationProvider';
import { useOpenRecords } from '../../../framework/navigation/OpenRecordsProvider';
import { AppCloseRecordsDialog } from './AppCloseRecordsDialog';
import { SessionExpiryWarning } from '../../auth/SessionExpiryWarning';
import { useApplicationOverlays } from '../../../framework/runtime/applicationUi';
import { AppEntityEditorHost } from './AppEntityEditorHost';
import { AppNavigationPrompt } from './AppNavigationPrompt';
import { AppCustomSearchDialog } from './AppCustomSearchDialog';
import { AppModuleSearchDialog } from './AppModuleSearchDialog';
/** Application-wide confirmation, navigation and entity editor overlays. */
export function AppOverlays(){
 const confirmationPending=useAppConfirmationPending();
 const app=useApplicationOverlays();
 const {close}=useOpenRecords();
 const {blocking,restrictionStale,refresh}=useNotifications();
 const {tabNavigationPrompt,resolveTabNavigation,
 editor,setEditor,notify}=app;
 return <>
  <AppConfirmationHost />
  <AppModuleSearchDialog />
  <AppCustomSearchDialog />
  <div className="app-system-warning-stack">
   <MandatoryNotification item={blocking} stale={restrictionStale} refresh={refresh}/>
   <ApiConnectivityWarning />
   <SessionExpiryWarning />
  </div>
  {close.choices&&<AppCloseRecordsDialog records={close.choices} onResolve={close.resolve}/>}
  {tabNavigationPrompt&&!confirmationPending&&<AppNavigationPrompt title={app.dirtyTitle??'Unsaved changes'} onResolve={resolveTabNavigation}/>}
  {editor&&<AppEntityEditorHost editor={editor} onClose={()=>setEditor(null)}
   onRequestClose={app.requestEditorClose} onAfterSave={app.flushRemoteWrites}
   onSaveError={error=>notify.error(`Save failed: ${String(error)}`)}/>}
 </>;
}
