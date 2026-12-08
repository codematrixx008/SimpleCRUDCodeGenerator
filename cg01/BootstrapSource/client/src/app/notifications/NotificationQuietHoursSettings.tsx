import { useEffect, useState } from 'react';
import { BsButtonControl, BsCheckboxControl, BsInputControl, useBsMessages } from 'my-bs-controls';
import { useAccountPreferences } from '../auth/AccountPreferencesProvider';
import { validQuietHours } from '../auth/accountPreferencesSnapshot';

export function NotificationQuietHoursSettings() {
  const text = useBsMessages();
  const [expanded, setExpanded] = useState(false);
  const { quietHours, update } = useAccountPreferences();
  const [enabled, setEnabled] = useState(false);
  const [start, setStart] = useState('22:00');
  const [end, setEnd] = useState('07:00');

  useEffect(() => {
    const saved = quietHours && validQuietHours(quietHours) ? quietHours : undefined;
    setEnabled(Boolean(saved));
    if (saved) {
      setStart(saved.slice(0, 5));
      setEnd(saved.slice(6));
    }
  }, [quietHours]);

  if (quietHours === undefined) return null;
  const value = enabled ? `${start}-${end}` : 'off';
  return <div className="app-notification-status">
    <BsButtonControl variant="secondary" type="button" className="app-navbar-card-action" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{text('NotificationQuietHours', 'Quiet hours')}</BsButtonControl>
    {expanded && <>
    <p>{text('NotificationQuietDescription', 'Uses your account time zone. The inbox and mandatory notices stay active.')}</p>
    <BsCheckboxControl checked={enabled} onChange={event => setEnabled(event.target.checked)} label={text('NotificationQuietEnable', 'Mute optional browser alerts')} />
    {enabled && <div className="app-notification-actions">
      <BsInputControl label={text('NotificationQuietStart', 'Start')} type="time" value={start} clearable={false} onChange={event => setStart(event.target.value)} />
      <BsInputControl label={text('NotificationQuietEnd', 'End')} type="time" value={end} clearable={false} onChange={event => setEnd(event.target.value)} />
    </div>}
    <BsButtonControl variant="primary" className="app-navbar-card-action" type="button" disabled={value === quietHours || (enabled && !validQuietHours(value))}
      onClick={() => update({ 'notification.quietHours': value })}>{text('NotificationQuietSave', 'Save quiet hours')}</BsButtonControl>
    </>}
  </div>;
}
