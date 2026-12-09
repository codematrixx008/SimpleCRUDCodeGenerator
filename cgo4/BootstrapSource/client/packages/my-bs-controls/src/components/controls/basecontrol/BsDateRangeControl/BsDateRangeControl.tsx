import { type BsAutoComplete } from '../BsCommon/BsAutoComplete';
import { useState } from 'react';
import clsx from 'clsx';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { getBsNativeInputType, type BsFieldControlType } from '../../shared/BsControlType';
import type { BsDateRangeValue } from '../../shared/dateRange';
import { containerStyle, BsFieldChrome, type BsCommonProps, type BsFieldChromeProps } from '../BsCommon';
import { useBsControlBinding } from '../BsCommon/BsFormBinding';
import './BsDateRangeControl.css';

export interface BsDateRangeControlProps extends BsCommonProps, BsFieldChromeProps {
  /** Browser autocomplete hint for the editable value input. */
  autoComplete?: BsAutoComplete;
  controlType?: Extract<BsFieldControlType, 'DRG'>;
  value?: BsDateRangeValue | null;
  defaultValue?: BsDateRangeValue | null;
  readOnly?: boolean;
  onValueChange?: (value: BsDateRangeValue | null) => void;
  fromLabel?: string;
  toLabel?: string;
}

export function BsDateRangeControl(props: BsDateRangeControlProps) {
  const {
    autoComplete, id, fieldName, label, helpText, errorText, required, invalid, disabled, readOnly, visible,
    value, defaultValue, onValueChange, fromLabel, toLabel, className, style,
    fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur, profileField,
    layout, reserveMessageSpace, size, width, height, fullWidth, rtlEnabled, 'aria-describedby': describedBy, 'aria-errormessage': errorMessage,
  } = useBsControlBinding(props, 'dateRange');
  const text = useBsMessages();
  const [local, setLocal] = useState(defaultValue ?? null);
  const current = (value !== undefined ? value : local) ?? { from: '', to: '' };

  function update(side: keyof BsDateRangeValue, date: string) {
    if (disabled || readOnly) return;
    const next = { ...current, [side]: date };
    const range = next.from || next.to ? next : null;
    if (value === undefined) setLocal(range);
    onValueChange?.(range);
  }

  if (visible === false) return null;
  return (
    <BsFieldChrome
      id={id} fieldName={fieldName} label={label} required={required} helpText={helpText}
      errorText={errorText} style={{ ...containerStyle({ width, height, fullWidth, rtlEnabled }), ...style }}
      layout={layout} profileField={profileField} size={size}
      reserveMessageSpace={reserveMessageSpace}
      fieldClassName={fieldClassName} fieldLabelClassName={fieldLabelClassName}
      showErrorMessages={showErrorMessages} onFieldBlur={onFieldBlur}
    >
      <div className={clsx('bs-date-range', className)} role="group"
        aria-label={props['aria-label'] ?? (label ? undefined : text('DateRange', 'Date range'))}
        onBlur={event => {
          if (!fieldName && !profileField?.name && !event.currentTarget.contains(event.relatedTarget)) {
            onFieldBlur?.(id ?? '');
          }
        }}
        aria-labelledby={props['aria-labelledby'] ?? (label ? `${id}-label` : undefined)}>
        {(['from', 'to'] as const).map(side => (
          <label key={side} className="bs-date-range-date">
            <span>{side === 'from' ? fromLabel ?? text('From', 'From') : toLabel ?? text('To', 'To')}</span>
            <input autoComplete={autoComplete}
              id={side === 'from' ? id : `${id}-to`}
              className="form-control"
              type={getBsNativeInputType('DAT')}
              value={current[side]}
              required={required}
              disabled={disabled}
              readOnly={readOnly}
              aria-invalid={Boolean(invalid || errorText) || undefined}
              aria-describedby={describedBy}
              aria-errormessage={errorMessage}
              onChange={event => update(side, event.currentTarget.value)}
            />
          </label>
        ))}
      </div>
    </BsFieldChrome>
  );
}
