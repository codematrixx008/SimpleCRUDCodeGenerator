import { forwardRef, useEffect, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type Ref } from 'react';
import clsx from 'clsx';
import { useBsControlBinding, bsFieldA11y } from '../BsCommon/BsFormBinding';
import { BsCommonProps, BsFieldChromeProps, BsFieldChrome, containerStyle, fieldTone, sizePad } from '../BsCommon/BsCommon';
import { useBsControlDefaults } from '../BsCommon/BsControlConfig';
import { BsTemporalInput } from './BsTemporalInput';
import { dispatchBsInputClear } from '../BsCommon/BsInputAffixes';
import { readInstant, type ValueFormat } from '../../shared/temporalFormatting';

export type BsDateTimeInputControlProps = BsCommonProps & BsFieldChromeProps & Omit<InputHTMLAttributes<HTMLInputElement>,
  'size' | 'type' | 'value' | 'defaultValue' | 'onChange' | 'max' | 'min'> & {
  value?: string | Date | null;
  defaultValue?: string | Date | null;
  initialValue?: string | Date | null;
  min?: string;
  max?: string;
  valueKind?: 'instant' | 'localDateTime';
  format?: ValueFormat;
  clearable?: boolean;
  onValueChange?: (value: string) => void;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  onDirtyChange?: (isDirty: boolean) => void;
};
export type BsTimeInputControlProps = Omit<BsDateTimeInputControlProps, 'valueKind'>;

export const BsDateTimeInputControl = forwardRef<HTMLInputElement, BsDateTimeInputControlProps>(
  function BsDateTimeInputControl(props, ref) {
    return <TemporalControl {...props} kind="datetime" inputRef={ref} />;
  },
);
export const BsTimeInputControl = forwardRef<HTMLInputElement, BsTimeInputControlProps>(
  function BsTimeInputControl(props, ref) {
    return <TemporalControl {...props} kind="time" inputRef={ref} />;
  },
);

function TemporalControl({ kind, inputRef, ...source }: BsDateTimeInputControlProps & {
  kind: 'datetime' | 'time';
  inputRef: Ref<HTMLInputElement>;
}) {
  const props = useBsControlBinding(source, kind) as BsDateTimeInputControlProps & {
    __bsValidationActive?: boolean;
    onInvalidInput?: (message: string) => void;
  };
  const d = useBsControlDefaults();
  const { size = d.size, disabled, invalid, fullWidth, hint, rtlEnabled, visible = true,
    width, height, layout, floatingLabel, labelColClassName, controlColClassName,
    className, id, label, helpText, errorText, successText, required, reserveMessageSpace,
    profileField, fieldName, fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur,
    style, initialValue, defaultValue, onDirtyChange, value, onValueChange, onChange, onInvalidInput,
    valueKind = 'instant', format, clearable = true, __bsValidationActive, ...input } = props;
  const normalize = (raw: string | Date | null | undefined) => raw instanceof Date
    ? valueKind === 'instant' ? raw.toISOString() : raw.toISOString().slice(0, -1)
    : raw ?? '';
  const baseline = normalize(initialValue ?? defaultValue);
  const [local, setLocal] = useState(baseline);
  const previousBaseline = useRef(baseline);
  useEffect(() => {
    if (value === undefined && previousBaseline.current !== baseline) setLocal(baseline);
    previousBaseline.current = baseline;
  }, [baseline, value]);
  const canonical = value === undefined ? local : normalize(value);
  const isInvalid = Boolean(invalid || errorText);

  function change(next: string, event?: ChangeEvent<HTMLInputElement>) {
    const previousInstant = kind === 'datetime' && valueKind === 'instant' ? readInstant(canonical) : undefined;
    const unchanged = previousInstant && previousInstant.getTime() === readInstant(next)?.getTime();
    const settled = unchanged ? canonical : next;
    if (value === undefined) setLocal(settled);
    onValueChange?.(settled);
    if (onChange && event) {
      const target = event.currentTarget.cloneNode(false) as HTMLInputElement;
      target.type = 'text';
      target.value = settled;
      onChange({ ...event, target, currentTarget: target });
    }
    onDirtyChange?.(settled !== baseline);
  }

  if (!visible) return null;
  return <BsFieldChrome id={id} label={label} profileField={profileField} fieldName={fieldName}
    fieldClassName={fieldClassName} fieldLabelClassName={fieldLabelClassName}
    showErrorMessages={showErrorMessages} onFieldBlur={onFieldBlur} helpText={helpText}
    errorText={errorText} successText={successText} required={required} reserveMessageSpace={reserveMessageSpace}
    className={clsx(fullWidth && 'w-100')}
    style={{ ...containerStyle({ width, height, rtlEnabled, fullWidth }), ...style }}
    layout={layout} floatingLabel={floatingLabel} labelColClassName={labelColClassName}
    controlColClassName={controlColClassName}>
    <BsTemporalInput {...input} {...bsFieldA11y(props, id!, d)} ref={inputRef} id={id}
      kind={kind} value={canonical} valueKind={valueKind} format={format} name={input.name ?? fieldName}
      title={hint} disabled={disabled} aria-invalid={isInvalid || undefined}
      className={clsx('bs-date-field', 'form-control', sizePad(size), fieldTone(isInvalid), className)}
      clear={clearable ? { label: `Clear ${label || kind}`, onClear: field => {
        if (onChange && field) dispatchBsInputClear(field);
        else change('');
      } } : undefined}
      onValueChange={change} onInvalidInput={onInvalidInput} />
  </BsFieldChrome>;
}
export default BsDateTimeInputControl;
