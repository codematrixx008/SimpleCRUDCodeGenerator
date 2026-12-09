import { BsButtonControl, useBsMessages } from 'my-bs-controls';
import { useSessionExpiryWarning } from './useSessionExpiryWarning';
import { useApiConnectivity } from '../connectivity/ApiConnectivityProvider';
export function SessionExpiryWarning(){
  const state=useSessionExpiryWarning(),t=useBsMessages(),api=useApiConnectivity();
  // Suppress only a transport-only session-check failure; never hide a known expiry countdown.
  const connectionLost=api.status==='offline'||api.status==='service-unavailable';
  if(!state.visible||(connectionLost&&state.error&&(state.remaining===null||state.remaining>0)))return null;
  return <aside className="app-session-warning" aria-label={t('SessionStatus','Session status')}>
    <p role="status">{state.error?t('SessionCheckFailed','Could not check the session.'):state.remaining===0?t('SessionExpiryCheck','Checking whether your session has ended…'):t('SessionExpiresSoon','Your session expires soon.')}</p>
    {state.remaining!==null&&state.remaining>0&&<output aria-label={t('SessionTimeRemaining','Time remaining')}>{Math.floor(state.remaining/60)}:{String(state.remaining%60).padStart(2,'0')}</output>}
    {state.canExtend&&!state.error&&<BsButtonControl variant="primary" disabled={state.busy} onClick={()=>void state.refresh(true)}>{t('ExtendSession','Extend session')}</BsButtonControl>}
    <BsButtonControl variant="secondary" disabled={state.busy} onClick={()=>void state.refresh()}>{t('CheckSession','Check session')}</BsButtonControl>
  </aside>;
}
