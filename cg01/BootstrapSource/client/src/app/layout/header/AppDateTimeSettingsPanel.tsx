import { BsButtonControl } from 'my-bs-controls';
import { BsDropdownControl } from 'my-bs-controls';
import { useBsFormatValue, useBsMessages } from 'my-bs-controls';
import { useAppSelector } from '../../../framework/state/hooks';
import { normalizeNumericAlignment } from '../../../framework/state/numericPreferences';
import {
  DATE_FORMAT_OPTIONS, TIME_FORMAT_OPTIONS, TIME_ZONE_OPTIONS,
} from '../../../framework/state/dateTimePreferences';

import { useAccountPreferences } from '../../auth/AccountPreferencesProvider';

export function AppDateTimeSettingsPanel({ onDone }: { onDone: () => void }) {
  const uiText = useBsMessages();
  const preferences = useAppSelector(state => state.preferences.dateTime);
  const numericAlignment = useAppSelector(state => state.preferences.numericAlignment);
  const account = useAccountPreferences();
  const { formatTemporal } = useBsFormatValue();

  const sampleDate = formatTemporal('date', '2026-12-25', 'en-US') ?? 'Dec 25, 2026';
  const sampleTime = formatTemporal('time', '15:30', 'en-US') ?? '15:30';
  const sampleDateTime = formatTemporal('datetime', '2026-12-25T15:30:00Z', 'en-US') ?? 'Dec 25, 2026, 3:30 PM';

  return (
    <section className="app-navbar-card-body app-navbar-format" aria-label={uiText("DateAndTimePreferences", "Date and time preferences")}>
      <h3>{uiText("ValueFormatting", "Value Formatting")}</h3>
      <BsDropdownControl value={preferences.date} onChange={value => account.update({ 'format.date': String(value) })} label={String(uiText("DateFormat", "Date format"))} clearable={false} options={DATE_FORMAT_OPTIONS.map(([id, label]) => ({ value: id, label: String(label) }))} />
      <BsDropdownControl value={preferences.time} onChange={value => account.update({ 'format.time': String(value) })} label={String(uiText("TimeFormat", "Time format"))} clearable={false} options={TIME_FORMAT_OPTIONS.map(([id, label]) => ({ value: id, label: String(label) }))} />
      <BsDropdownControl value={preferences.timeZone} onChange={value => account.update({ 'format.timeZone': String(value) })} label={String(uiText("Timezone", "Timezone"))} clearable={false} options={TIME_ZONE_OPTIONS.map(([id, label]) => ({ value: id, label: String(label) }))} />
      <BsDropdownControl value={numericAlignment} onChange={value => account.update({ 'format.numericAlignment': normalizeNumericAlignment(String(value)) })} label={String(uiText("NumberAlignment", "Number alignment"))} clearable={false} options={[({ value: "right", label: String(uiText("Right", "Right")) }),({ value: "left", label: String(uiText("Left", "Left")) }),({ value: "center", label: String(uiText("Center", "Center")) })]} />
      <div className="app-navbar-format-examples" aria-live="polite">
        <p>{uiText('Date','Date')} · {sampleDate}</p>
        <p>{uiText('Time','Time')} · {sampleTime}</p>
        <p>{uiText('DateAndTime','Date and time')} · {sampleDateTime}</p>
      </div>
      <div className="app-navbar-format-actions">
        <BsButtonControl variant="secondary" type="button" className="bs-btn bs-btn-secondary bs-btn-sm" onClick={() => {
          account.update({
            'format.date': null, 'format.time': null, 'format.timeZone': null, 'format.numericAlignment': null,
          });
        }}>{uiText("Reset", "Reset")}</BsButtonControl>
        <BsButtonControl variant="primary" type="button" className="bs-btn bs-btn-primary bs-btn-sm" onClick={onDone}>{uiText("Done", "Done")}</BsButtonControl>
      </div>
    </section>
  );
}
