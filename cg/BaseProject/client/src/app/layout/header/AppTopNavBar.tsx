import type { BsNotify } from 'my-bs-controls';
import { BsButtonControl } from 'my-bs-controls';
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { CircleHelp, House } from 'lucide-react';
import { useBsMessages } from 'my-bs-controls';
import { applicationFeatures } from '../../../framework/appFeatures';
import { AppTopNavSearch, useTopNavSearch } from '../../../framework/search/topNav';
import type { FormPreferences } from '../../../framework/state/formPreferences';
import { useAccountPreferences } from '../../auth/AccountPreferencesProvider';
import { appBrand } from '../../config/branding';
import { AppAccountMenu } from './AppAccountMenu';
import { AppFormSettingsButton } from './AppFormSettingsButton';
import { AppLanguageSettingsButton } from './AppLanguageSettingsButton';
import { verifyNotificationTarget } from '../../notifications/notificationApi';
import { AppNotificationBell } from '../../notifications/AppNotificationBell';
import './AppTopNavBar.css';

// Keep this hidden unless a developer intentionally enables it to inspect form layouts.
const SHOW_FORM_LAYOUT_SETTINGS = false;
// The Help button opens the development demo tip.
const SHOW_DEMO_HELP = false;

type Panel = 'language' | 'notifications' | 'profile';

interface Props {
  onHome: () => void;
  formPreferences: FormPreferences;
  setFormPreferences: Dispatch<SetStateAction<FormPreferences>>;
  setNoticeDismissed: (value: boolean) => void;
  notify: BsNotify;
}

export function AppTopNavBar({ onHome, formPreferences, setFormPreferences, setNoticeDismissed, notify }: Props) {
  const uiText = useBsMessages();
  const preferences = useAccountPreferences();
  const [panel, setPanel] = useState<Panel | null>(null);

  useEffect(() => {
    let mounted = true;
    const requests = new AbortController();
    const eventIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    async function canOpen(id: unknown) {
      if (typeof id !== 'string' || !eventIdPattern.test(id)) return false;
      try {
        await verifyNotificationTarget(id, AbortSignal.any([requests.signal, AbortSignal.timeout(1800)]));
        return mounted;
      } catch { return false; }
    }

    const location = new URL(window.location.href);
    if (location.searchParams.get('notifications') === '1') {
      const target = new URLSearchParams(location.hash.slice(1)).get('notification');
      if (target === null) setPanel('notifications');
      else void canOpen(target).then(allowed => {
        if (allowed) setPanel('notifications');
      });
    }
    function onWorkerMessage(event: MessageEvent) {
      if (!event.source || !('scriptURL' in event.source)
          || event.source.scriptURL !== `${window.location.origin}/notification-sw.js`) return;
      if (event.data?.type === 'VerifyNotificationWindow' && event.ports[0]) {
        const port = event.ports[0];
        void canOpen(event.data.id).then(allowed => {
          port.postMessage(allowed);
          port.close();
        });
      } else if (event.data?.type === 'OpenNotifications') {
        void canOpen(event.data.id).then(allowed => { if (allowed) setPanel('notifications'); });
      }
    }
    navigator.serviceWorker?.addEventListener('message', onWorkerMessage);
    return () => {
      mounted = false;
      requests.abort();
      navigator.serviceWorker?.removeEventListener('message', onWorkerMessage);
    };
  }, []);

  function toggle(target: Panel) {
    setPanel(current => current === target ? null : target);
  }

  function close(target: Panel) {
    setPanel(current => current === target ? null : current);
  }

  return (
    <header className="topbar">
      <BsButtonControl variant="secondary" type="button" className="brand" onClick={onHome} title={`${appBrand.displayName} Home`}>
        <span className="brand-smart">{appBrand.displayName}</span>
      </BsButtonControl>
      <BsButtonControl variant="secondary"
        type="button"
        className="topbar-home"
        aria-label={uiText('Home', 'Home')}
        title={uiText('Home', 'Home')}
        onClick={onHome}
      >
        <House size={20} fill="currentColor" aria-hidden="true" />
      </BsButtonControl>
      {applicationFeatures.topNavSearch && <TopSearchSlot />}
      <div className="topbar-spacer" />
      {preferences.error && (
        <span className="topbar-settings-error" role="alert">
          {uiText('SaveSettingsFailed', 'Settings could not be saved.')}
        </span>
      )}
      <div className="topbar-actions">
        {SHOW_FORM_LAYOUT_SETTINGS && (
          <AppFormSettingsButton preferences={formPreferences} onChange={setFormPreferences} />
        )}
        {SHOW_DEMO_HELP && (
          <BsButtonControl variant="secondary"
            type="button"
            className="top-action"
            title={uiText('Help', 'Help')}
            aria-label={uiText('Help', 'Help')}
            onClick={() => {
              setNoticeDismissed(false);
              notify('Use the page toolbar and tabs to manage records.');
            }}
          >
            <CircleHelp size={22} aria-hidden="true" />
          </BsButtonControl>
        )}
        <AppLanguageSettingsButton
          open={panel === 'language'}
          onToggle={() => toggle('language')}
          onClose={() => close('language')}
        />
        <AppNotificationBell
          open={panel === 'notifications'}
          onToggle={() => toggle('notifications')}
          onClose={() => close('notifications')}
        />
        <AppAccountMenu
          open={panel === 'profile'}
          onToggle={() => toggle('profile')}
          onClose={() => close('profile')}
        />
      </div>
    </header>
  );
}

function TopSearchSlot() {
  const search = useTopNavSearch();
  return <AppTopNavSearch {...search} />;
}
