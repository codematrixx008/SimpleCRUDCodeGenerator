import { forwardRef, useState } from 'react';
import clsx from 'clsx';
import { useSchemaFormField } from '../../../../forms/SchemaFormContext';
import { useBsControlBinding } from '../BsCommon/BsFormBinding';
import { BsInputControl, type BsInputControlProps } from '../BsInputControl/BsInputControl';
import { formatExactNumber, isExactDecimal, isSignedBigInt64 } from '../../shared/exactNumericFormatting';
import { moneyFormat } from '../../shared/numericFormatting';
import { useBsFormatValue } from '../../shared/useBsFormatValue';
import './BsExactNumberInputControl.css';

export type BsExactNumberInputControlProps = Omit<BsInputControlProps,
  'type' | 'value' | 'initialValue' | 'defaultValue' | 'onDirtyChange'> & {
  fieldName: string;
  value?: string | null;
};

/** Edits the canonical string and formats valid values when the input loses focus. */
export const BsExactNumberInputControl = forwardRef<HTMLInputElement, BsExactNumberInputControlProps>(
  function BsExactNumberInputControl(props, ref) {
    const field = useSchemaFormField(props.fieldName);
    const { value, className, suffixIcon, onChange, onFocus, onBlur, onClear, ...input } =
      useBsControlBinding(props, 'text', 'exact-number');
    const { formatConfig } = useBsFormatValue();
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const controlled = value !== undefined;
    const raw = controlled ? value ?? '' : draft;
    const exact = field?.ExactNumber;
    const scale = exact?.kind === 'decimal' ? exact.scale : 0;
    const valid = exact?.kind === 'bigint' ? isSignedBigInt64(raw)
      : exact?.kind === 'decimal' && isExactDecimal(raw, scale);
    const format = moneyFormat(field?.Format, formatConfig.temporalFormats?.timeZone);
    const alignment = formatConfig.numericAlignment ?? 'right';
    const display = !editing && valid ? formatExactNumber(raw, scale, format) : raw;

    return <BsInputControl {...input} ref={ref} binding="manual" validationRegistration="presentation"
      type="text" value={display} inputMode={exact?.kind === 'bigint' ? 'numeric' : 'decimal'}
      className={clsx(className, `bs-exact-number-${alignment}`)}
      suffixIcon={suffixIcon ?? (exact?.kind === 'decimal' && exact.percent && !editing ? '%' : undefined)}
      onFocus={event => { setEditing(true); onFocus?.(event); }}
      onBlur={event => { setEditing(false); onBlur?.(event); }}
      onChange={event => {
        if (!controlled) setDraft(event.target.value);
        onChange?.(event);
      }}
      onClear={onClear && (() => {
        if (!controlled) setDraft('');
        onClear();
      })} />;
  },
);
