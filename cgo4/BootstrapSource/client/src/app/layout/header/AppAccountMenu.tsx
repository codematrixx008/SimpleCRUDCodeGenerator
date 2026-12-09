import { BsButtonControl } from 'my-bs-controls';
import { useState } from 'react';
import { ArrowLeft, CalendarClock, CircleUserRound, LogOut, Settings2, UserRound } from 'lucide-react';
import { useBsMessages } from 'my-bs-controls';
import { useFrameworkRuntime } from '../../../framework/runtime/FrameworkRuntimeProvider';
import { useAuth } from '../../auth/AuthProvider';
import { AppDateTimeSettingsPanel } from './AppDateTimeSettingsPanel';
import { AppGridDefaultsDialog } from './AppGridDefaultsDialog';
import { AppNavbarPopup, type AppNavbarPopupState } from './AppNavbarPopup';

export function AppAccountMenu({ open, onToggle, onClose }: AppNavbarPopupState) {
  const { account, logout } = useAuth();
  const app = useFrameworkRuntime();
  const text = useBsMessages();
  const [view, setView] = useState<'menu' | 'profile' | 'date-time'>('menu');
  const [gridOpen, setGridOpen] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const profileLabel = text('Profile', 'Profile');

  function signOut() {
    void app.gate.request(app.currentTarget, async () => {
      setError(false);
      setBusy(true);
      try {
        await logout();
      } catch {
        setError(true);
      } finally {
        setBusy(false);
      }
    }, async () => undefined);
  }

  return (
    <>
      <AppNavbarPopup
        label={profileLabel}
        open={open}
        onToggle={() => {
          if (!open) setView('menu');
          onToggle();
        }}
        onClose={onClose}
        trigger={<CircleUserRound size={22} aria-hidden="true" />}
        width={288}
      >
        <div className="app-navbar-card-heading">
          <h2>{account?.displayName || account?.userCode || profileLabel}</h2>
        </div>
        {view === 'menu' ? (
          <>
            <BsButtonControl variant="secondary" type="button" className="app-navbar-card-action" autoFocus onClick={() => setView('profile')}>
              <UserRound size={16} aria-hidden="true" />
              {profileLabel}
            </BsButtonControl>
            <BsButtonControl variant="secondary" type="button" className="app-navbar-card-action" onClick={() => setView('date-time')}>
              <CalendarClock size={16} aria-hidden="true" />
              {text('DateTimeSettingsHeading', 'Date & Time Settings')}
            </BsButtonControl>
            <BsButtonControl variant="secondary"
              type="button"
              className="app-navbar-card-action"
              onClick={() => {
                onClose();
                setGridOpen(true);
              }}
            >
              <Settings2 size={16} aria-hidden="true" />
              {text('ApplicationGridDefaults', 'Application grid defaults')}
            </BsButtonControl>
            <BsButtonControl variant="secondary" type="button" className="app-navbar-card-action app-navbar-sign-out" disabled={busy} onClick={signOut}>
              <LogOut size={16} aria-hidden="true" />
              {text('SignOut', 'Sign out')}
            </BsButtonControl>
            {error && <p className="app-navbar-card-error" role="alert">{text('SignOutFailed', 'Sign out failed.')}</p>}
          </>
        ) : (
          <>
            <BsButtonControl variant="secondary" type="button" className="app-navbar-card-action" autoFocus onClick={() => setView('menu')}>
              <ArrowLeft size={16} aria-hidden="true" />
              {text('Back', 'Back')}
            </BsButtonControl>
            {view === 'profile' ? (
              <div className="app-navbar-card-body">
                <h3>{profileLabel}</h3>
                <dl className="app-navbar-account-details">
                  <dt>{text('Name', 'Name')}</dt>
                  <dd>{account?.displayName}</dd>
                  <dt>{text('UserCode', 'User code')}</dt>
                  <dd>{account?.userCode}</dd>
                </dl>
              </div>
            ) : (
              <AppDateTimeSettingsPanel onDone={() => setView('menu')} />
            )}
          </>
        )}
      </AppNavbarPopup>
      {gridOpen && <AppGridDefaultsDialog onClose={() => setGridOpen(false)} />}
    </>
  );
}
