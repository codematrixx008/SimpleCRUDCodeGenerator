import { BS_INTERNAL_AUTO_COMPLETE, BS_DEFAULT_AUTO_COMPLETE } from '../BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { forwardRef, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import {
  parseTemporalText, resolveTemporalFormat, temporalDisplay, temporalPickerValue,
  type TemporalKind, type ValueFormat,
} from '../../shared/temporalFormatting';
import { useBsFormatValue } from '../../shared/useBsFormatValue';
import { BsClearInputButton, BsInputAffixes } from '../BsCommon/BsInputAffixes';
import './BsTemporalInput.css';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type' | 'prefix'> {
  kind: TemporalKind;
  value: string;
  valueKind?: 'instant' | 'localDateTime';
  format?: ValueFormat;
  showPicker?: boolean;
  prefix?: ReactNode;
  suffix?: ReactNode;
  clear?: Pick<React.ComponentProps<typeof BsClearInputButton>, 'label' | 'onClear'>;
  onValueChange: (value: string, event?: ChangeEvent<HTMLInputElement>) => void;
  onInvalidInput?: (message: string) => void;
}

export const BsTemporalInput = forwardRef<HTMLInputElement, Props>(function BsTemporalInput({
  kind, value, valueKind = 'instant', format, showPicker = true, prefix, suffix, clear, onValueChange, onInvalidInput,
  onBlur, onKeyDown, min, max, step, readOnly, disabled, autoComplete = BS_DEFAULT_AUTO_COMPLETE, ...input
}, ref) {
  const uiText = useBsMessages();
  const { formatConfig } = useBsFormatValue();
  const effective = resolveTemporalFormat(formatConfig.temporalFormats, format);
  const formatKey = JSON.stringify(effective);
  const [draft, setDraft] = useState<{ text: string; formatKey: string }>();
  const [issue, setIssue] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const display = temporalDisplay(kind, value, effective, valueKind, true) ?? value;
  const showDraft = !readOnly && !disabled && (issue || draft?.formatKey === formatKey);

  function apply(event: ChangeEvent<HTMLInputElement>, fromPicker = false) {
    const text = event.currentTarget.value;
    const parsed = parseTemporalText(kind, text,
      fromPicker ? { ...effective, date: 'iso', time: '24h' } : effective, valueKind, value);
    setDraft(fromPicker && !parsed.error ? undefined : { text, formatKey });
    setIssue(parsed.error ?? '');
    if (parsed.error !== undefined) onInvalidInput?.(parsed.error);
    else onValueChange(parsed.value, event);
  }

  const pickerType = kind === 'datetime' ? 'datetime-local' : kind;
  const editable = !readOnly && !disabled;
  const text = showDraft && draft ? draft.text : display;
  const showCalendar = editable && showPicker;
  const clearAction = editable && text ? clear : undefined;
  function openPicker() {
    const native = picker.current;
    if (!native) return;
    try {
      if (native.showPicker) native.showPicker();
      else { native.focus(); native.click(); }
    } catch { native.focus(); }
  }
  return <span className="bs-temporal-input">
    <span className="bs-affix-frame bs-temporal-frame">
      {prefix && <BsInputAffixes side="start"><span className="bs-date-prefix">{prefix}</span></BsInputAffixes>}
      <input {...input} ref={ref} type="text" value={text}
        className={`${input.className ?? ''} bs-affix-field`}
        autoComplete={autoComplete} readOnly={readOnly} disabled={disabled}
        aria-invalid={Boolean(issue) || input['aria-invalid']}
        onChange={event => apply(event)}
        onKeyDown={event => {
          onKeyDown?.(event);
          if (!event.defaultPrevented && !event.nativeEvent.isComposing && showCalendar && event.altKey && event.key === 'ArrowDown') {
            event.preventDefault(); openPicker();
          }
        }}
        onBlur={event => {
          if (!issue) setDraft(undefined);
          onBlur?.(event);
        }} />
      {(suffix || clearAction || showCalendar) && <BsInputAffixes side="end">
        {suffix && <span className="bs-date-suffix">{suffix}</span>}
        {clearAction && <BsClearInputButton skipTab className="bs-date-clear" label={clearAction.label}
          onClear={field => {
            setDraft(undefined);
            setIssue('');
            clearAction.onClear(field);
          }} />}
        {showCalendar && <>
          <button type="button" aria-label={kind === 'time' ? uiText('OpenTimePicker','Open time picker') : uiText('OpenCalendar','Open calendar')}
            className="bs-temporal-picker-button" onClick={openPicker}>
            {kind === 'time'
              ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" /><path d="M12 6v6m0 0 4 2" />
                </svg>
              : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                  <rect x="4" y="6" width="16" height="15" rx="2" /><path d="M8 6V3m8 3V3M4 11h16" />
                </svg>}
          </button>
          <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} ref={picker} type={pickerType} tabIndex={-1} aria-hidden="true" step={step}
            min={min} max={max} value={temporalPickerValue(kind, value, effective, valueKind)}
            className="bs-temporal-picker-native" onChange={event => apply(event, true)} />
        </>}
      </BsInputAffixes>}
    </span>
    {issue && !onInvalidInput && <small className="bs-temporal-issue" role="alert">{issue}</small>}
  </span>;
});
