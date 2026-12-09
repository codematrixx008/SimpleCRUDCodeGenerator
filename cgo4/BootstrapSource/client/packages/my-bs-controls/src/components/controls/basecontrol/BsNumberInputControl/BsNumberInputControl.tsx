import { handleBsFieldEnter, type BsKeyboardOptions } from "../BsCommon/BsKeyboard";
import { formatMoneyDraft, formatNumericValue, moneyFormat, parseMoneyInput, type NumericValueKind } from '../../shared/numericFormatting';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useBsFormatValue } from '../../shared/useBsFormatValue';
import type { NumericAlignment, ValueFormat } from '../../shared/temporalFormatting';
import { BsClearInputButton, BsInputAffixes, dispatchBsInputClear, dispatchBsInputValue } from "../BsCommon/BsInputAffixes";
import { useBsControlBinding } from "../BsCommon/BsFormBinding";
import React, {
  forwardRef,
  InputHTMLAttributes,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import clsx from "clsx";
import "./BsNumberInput.css";
import {
  BsCommonProps,
  BsFieldChromeProps,
  BsFieldChrome,
  useBsControlDefaults,
  containerStyle,
  sizePad,
  fieldTone,
} from "../BsCommon";

export type NumberInputVariant = "outline" | "filled" | "underline";
export type NumberInputTone = "primary" | "success" | "warning" | "error";
export type StepType = "discrete" | "continuous";

export interface BsNumberInputControlProps
  extends BsCommonProps,
    BsFieldChromeProps,
    Pick<BsKeyboardOptions, "enterKeyBehavior" | "escapeClearsValue">,
    Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "type" | "onChange" | "min" | "max" | "step"> {
  /** Dirty tracking, aligned with BsInputControl. */
  initialValue?: number | string | null;
  onDirtyChange?: (isDirty: boolean) => void;
  /** Same signature as native input. */
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  variant?: NumberInputVariant;
  tone?: NumberInputTone;
  rounded?: boolean;
  showControls?: boolean;
  controlsPosition?: "right" | "left" | "both";
  prefixIcon?: React.ReactNode;
  suffixIcon?: React.ReactNode;
  min?: number;
  max?: number;
  step?: number;
  stepType?: StepType;
  precision?: number;
  allowNegative?: boolean;
  valueKind?: NumericValueKind;
  align?: NumericAlignment;
  onInvalidInput?: (message: string) => void;
  format?: ValueFormat;
  formatValue?: (value: number) => string;
  parseValue?: (value: string) => number;
  valid?: boolean;
  /** Optional clear action; in controlled mode the owner updates `value`. */
  clearable?: boolean;
  onClear?: () => void;
  onValueChange?: (value: number | null) => void;
  onIncrement?: (value: number) => void;
  onDecrement?: (value: number) => void;
}

export const BsNumberInputControl = forwardRef<HTMLInputElement, BsNumberInputControlProps>(
  function BsNumberInputControl(props, ref) {
    const resolved = useBsControlBinding(props, "number") as BsNumberInputControlProps & { spinButtons?: true };
    const text = useBsMessages();
    const automatic = Boolean((resolved as any).__bsValidationActive);
    delete (resolved as any).__bsValidationActive;
    const d = useBsControlDefaults();
    const generatedId = useId();
    const {
      // Defaults from context
      size = d.size,
      layout = d.layout,
      floatingLabel = d.floatingLabel,
      labelColClassName = d.labelColClassName,
      controlColClassName = d.controlColClassName,
      reserveMessageSpace = d.reserveMessageSpace,
      // BsCommon
      disabled,
      invalid,
      fullWidth,
      hint,
      rtlEnabled,
      visible = true,
      width,
      height,
      style,
      // BsFieldChrome
      id,
      label,
      helpText,
      errorText,
      successText,
      required,
      profileField,
      fieldName, fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur,
      // Dirty tracking
      initialValue,
      onDirtyChange,
      // Control props
      variant = "outline",
      tone = "primary",
      rounded = false,
      showControls,
      spinButtons,
      controlsPosition,
      prefixIcon: suppliedPrefix,
      suffixIcon: suppliedSuffix,
      min,
      max,
      step = 1,
      stepType = "discrete",
      precision: suppliedPrecision,
      allowNegative = true,
      valueKind,
      align,
      format,
      onInvalidInput,
      formatValue,
      parseValue,
      valid,
      clearable = true,
      onClear,
      onValueChange,
      onIncrement,
      onDecrement,
      value,
      defaultValue,
      onChange,
      onFocus,
      onBlur,
      onKeyDown,
      onWheel,
      readOnly,
      className,
      autoComplete,
      enterKeyBehavior = d.enterKeyBehavior,
      escapeClearsValue = d.escapeClearsValue,
      ...rest
    } = resolved;

    const { formatConfig } = useBsFormatValue();
    const isMoney = valueKind === 'currency';
    const precision = suppliedPrecision ?? (isMoney ? 2 : 0);
    const currencyFormat = moneyFormat({ fractionDigits: precision, ...format }, formatConfig.temporalFormats?.timeZone);
    const alignment = align ?? format?.align ?? formatConfig.numericAlignment ?? 'right';
    const [moneyDraft, setMoneyDraft] = useState<{ text: string; format: ValueFormat; error?: string }>();
    const isControlled = typeof value !== "undefined";
    const initialRef = useRef<number | null>(coerceNumber(initialValue ?? value ?? defaultValue));
    const [isFocused, setIsFocused] = useState(false);
    const [internalValue, setInternalValue] = useState<string>(() => normalizeDisplay(defaultValue));

    useEffect(() => {
      if (typeof initialValue !== "undefined") {
        initialRef.current = coerceNumber(initialValue);
      }
    }, [initialValue]);

    const [editRaw, setEditRaw] = useState<string | null>(null);
    const displayValue = isControlled ? automatic && editRaw !== null ? editRaw : normalizeDisplay(value) : internalValue;
    useEffect(() => {
      if (automatic && editRaw !== null && !Object.is(coerceNumber(editRaw, parseValue), coerceNumber(value, parseValue)))
        setEditRaw(null);
    }, [automatic, value, editRaw, parseValue]);
    const numericValue = isMoney
      ? coerceNumber(isControlled ? value : internalValue)
      : coerceNumber(displayValue, parseValue);
    const displayDigits = format?.fractionDigits ?? precision;
    const fixedDisplay = numericValue !== null && (valueKind === 'currency' || valueKind === 'decimal')
      && editRaw === null && Number.isInteger(displayDigits) && displayDigits >= 0 && displayDigits <= 20
      ? numericValue.toFixed(displayDigits) : displayValue;
    const moneyText = !isMoney || numericValue === null ? ''
      : isFocused && !readOnly && !disabled
        ? formatMoneyDraft(numericValue, currencyFormat)
        : formatValue?.(numericValue) ?? formatNumericValue(numericValue, suppliedPrefix ? 'decimal' : 'currency', currencyFormat);
    const keepMoneyDraft = isMoney && !readOnly && !disabled && moneyDraft &&
      (moneyDraft.error || isFocused && moneyDraft.format.locale === currencyFormat.locale &&
        moneyDraft.format.currency === currencyFormat.currency);
    const formatted = !isMoney && (readOnly || disabled) && valueKind && numericValue !== null
      ? formatNumericValue(numericValue, valueKind, { fractionDigits: precision, ...format })
      : undefined;
    const prefixIcon = suppliedPrefix;
    const suffixIcon = suppliedSuffix ?? (formatted === undefined && valueKind === 'percent' ? '%' : undefined);
    const moneyError = isMoney && moneyDraft?.error;
    const renderedError = errorText ?? (moneyError || undefined);
    const isInvalid = Boolean(invalid || renderedError);
    const canClear = Boolean(clearable && !disabled && !readOnly && (moneyDraft?.text || displayValue !== ''));
    const hasSuccess = Boolean(!isInvalid && (valid || successText));
    const inputId = id || `bs-number-${generatedId}`;

    const formatNumber = (next: number) => (formatValue ? formatValue(next) : next.toFixed(precision));

    const updateDirty = (next: number | null) => {
      onDirtyChange?.(String(next ?? "") !== String(initialRef.current ?? ""));
    };

    useEffect(() => {
      updateDirty(numericValue);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [numericValue, initialValue]);

    const applyValue = (nextRaw: string) => {
      const parsed = coerceNumber(nextRaw, parseValue);
      if (automatic) setEditRaw(nextRaw);
      if (!isControlled) setInternalValue(nextRaw);
      onValueChange?.(parsed);
      updateDirty(parsed);
      return parsed;
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (isMoney) {
        const raw = e.target.value;
        const draftFormat = keepMoneyDraft ? moneyDraft.format : currencyFormat;
        const amount = raw.trim() ? (parseValue ? coerceNumber(raw, parseValue) : parseMoneyInput(raw, draftFormat)) : null;
        const error = raw.trim() && (amount === null || !allowNegative && amount < 0)
          ? 'Enter a valid amount in the displayed number format.' : undefined;
        setMoneyDraft({ text: raw, format: draftFormat, error });
        if (error) onInvalidInput?.(error);
        else {
          if (!isControlled) setInternalValue(normalizeDisplay(amount));
          onValueChange?.(amount);
          updateDirty(amount);
        }
      } else applyValue(e.target.value);
      onChange?.(e);
    };

    const handleClear = (field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null) => {
      if (!canClear) return;
      if (!onClear && (!onValueChange || automatic) && onChange && field) {
        dispatchBsInputClear(field);
        return;
      }
      setMoneyDraft(undefined);
      if (automatic) setEditRaw(null);
      if (!isControlled) setInternalValue('');
      // Prefer a single controlled notification even when both callbacks are provided.
      if (onClear) onClear();
      else onValueChange?.(null);
      updateDirty(null);
    };

    const increment = () => {
      if (disabled || readOnly || moneyDraft?.error) return;
      setMoneyDraft(undefined);
      const next = Math.min(max ?? Infinity, (numericValue ?? min ?? 0) + step);
      const nextRaw = formatNumber(next);
      if (automatic && !isMoney) setEditRaw(nextRaw);
      if (!isControlled) setInternalValue(isMoney ? normalizeDisplay(next) : nextRaw);
      onValueChange?.(next);
      onIncrement?.(next);
      updateDirty(next);
    };

    const decrement = () => {
      if (disabled || readOnly || moneyDraft?.error) return;
      setMoneyDraft(undefined);
      let next = (numericValue ?? max ?? 0) - step;
      if (!allowNegative) next = Math.max(0, next);
      if (min !== undefined) next = Math.max(min, next);
      const nextRaw = formatNumber(next);
      if (automatic && !isMoney) setEditRaw(nextRaw);
      if (!isControlled) setInternalValue(isMoney ? normalizeDisplay(next) : nextRaw);
      onValueChange?.(next);
      onDecrement?.(next);
      updateDirty(next);
    };

    const lower = allowNegative ? min ?? -Infinity : Math.max(0, min ?? 0);
    const upper = max ?? Infinity;
    const canSpin = !disabled && !readOnly && Number.isFinite(step) && step > 0 && lower <= upper;
    const spin = (direction: 1 | -1, input: HTMLInputElement | null) => {
      if (!input || !canSpin) return;
      const base = numericValue ?? 0;
      const sum = base + direction * step;
      const digits = Math.max(decimalPlaces(base), decimalPlaces(step));
      const stepped = digits > 0 && digits <= 100 ? Number(sum.toFixed(digits)) : sum;
      const next = Math.min(upper, Math.max(lower, stepped));
      if (!Number.isFinite(next) || next === numericValue) return;
      dispatchBsInputValue(input, String(next));
      if (direction === 1) onIncrement?.(next);
      else onDecrement?.(next);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      onKeyDown?.(e);
      if (e.defaultPrevented || e.nativeEvent.isComposing || disabled || readOnly) return;
      if (e.key === "Escape" && escapeClearsValue && canClear) {
        e.preventDefault(); e.stopPropagation();
        handleClear(e.currentTarget);
        return;
      }
      if (e.key === "Enter") handleBsFieldEnter(e, enterKeyBehavior);
      if (!allowNegative && (e.key === "-" || e.key === "Subtract")) {
        e.preventDefault();
        return;
      }
      if ((spinButtons || showControls) && e.key === "ArrowUp") {
        e.preventDefault();
        if (spinButtons) spin(1, e.currentTarget);
        else increment();
        return;
      }
      if ((spinButtons || showControls) && e.key === "ArrowDown") {
        e.preventDefault();
        if (spinButtons) spin(-1, e.currentTarget);
        else decrement();
      }
    };

    const handleWheel = (e: React.WheelEvent<HTMLInputElement>) => {
      onWheel?.(e);
      if (e.defaultPrevented) return;
      e.currentTarget.blur();
    };

    if (visible === false) return null;

    return (
      <BsFieldChrome
        id={inputId}
        label={label}
        profileField={profileField} fieldName={fieldName}
        fieldClassName={fieldClassName} fieldLabelClassName={fieldLabelClassName}
        showErrorMessages={showErrorMessages} onFieldBlur={onFieldBlur}
        helpText={helpText}
        errorText={renderedError}
        successText={successText}
        required={required}
        reserveMessageSpace={reserveMessageSpace}
        layout={layout}
        floatingLabel={floatingLabel}
        labelColClassName={labelColClassName}
        controlColClassName={controlColClassName}
        className={clsx("bs-field", fullWidth && "w-100")}
        style={{
          ...containerStyle({ width, height, rtlEnabled, fullWidth }),
          ...style,
        }}
        size={size}
      >
        <div
          className={clsx(
            "bs-input",
            "bs-number-input",
            "bs-affix-frame",
            spinButtons && "bs-number-spin",
            size && `bs-input-${size}`,
            size && `bs-number-input-${size}`,
            variant && `bs-number-${variant}`,
            rounded && "bs-input-rounded",
            `bs-input-tone-${tone}`,
            `bs-number-controls-${controlsPosition ?? "right"}`,
            isFocused && "bs-number-focused",
            isInvalid && "bs-input-error",
            hasSuccess && "bs-input-success",
            disabled && "bs-input-disabled",
            readOnly && "bs-input-readonly"
          )}
        >
          {prefixIcon && <BsInputAffixes side="start"><span className="bs-number-prefix">{prefixIcon}</span></BsInputAffixes>}

          <input autoComplete={autoComplete}
            ref={ref}
            id={inputId}
            name={rest.name ?? fieldName}
            type={isMoney || formatted !== undefined ? 'text' : 'number'}
            inputMode={isMoney ? 'decimal' : undefined}
            style={{ textAlign: alignment }}
            title={hint}
            className={clsx(
              "form-control",
              "bs-input-field",
              "bs-number-field",
              "bs-affix-field",
              sizePad(size),
              fieldTone(isInvalid),
              hasSuccess && "is-valid",
              className
            )}
            value={isMoney ? keepMoneyDraft ? moneyDraft.text : moneyText : formatted ?? fixedDisplay}
            disabled={disabled}
            readOnly={readOnly}
            min={min}
            max={max}
            step={stepType === "continuous" ? "any" : step}
            onChange={handleChange}
            onFocus={(event) => {
              setIsFocused(true);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setIsFocused(false);
              if (!moneyDraft?.error) setMoneyDraft(undefined);
              onBlur?.(event);
            }}
            onKeyDown={handleKeyDown}
            onWheel={handleWheel}
            aria-invalid={isInvalid || undefined}
            aria-describedby={inputId ? `${inputId}-desc` : undefined}
            {...rest}
          />

          {(suffixIcon || canClear || spinButtons) && <BsInputAffixes side="end">
            {suffixIcon && <span className="bs-number-suffix">{suffixIcon}</span>}
            {canClear && <BsClearInputButton skipTab className="bs-number-clear"
              onClear={handleClear} label={`Clear ${label || id || 'number'}`} />}
            {spinButtons && (
              <span className="bs-number-spin-actions">
                {([-1, 1] as const).map(direction => (
                  <button key={direction} type="button" tabIndex={-1} aria-controls={inputId}
                    className="btn btn-outline-secondary btn-sm"
                    aria-label={direction === 1 ? text("IncreaseValue", "Increase value") : text("DecreaseValue", "Decrease value")}
                    disabled={!canSpin || (numericValue !== null && (direction === 1 ? numericValue >= upper : numericValue <= lower))}
                    onMouseDown={event => event.preventDefault()}
                    onClick={event => spin(direction, event.currentTarget.closest(".bs-number-input")?.querySelector("input") ?? null)}>
                    {direction === 1 ? "+" : "−"}
                  </button>
                ))}
              </span>
            )}
          </BsInputAffixes>}
        </div>
      </BsFieldChrome>
    );
  }
);

function decimalPlaces(value: number): number {
  const [coefficient, exponent = '0'] = String(value).toLowerCase().split('e');
  return (coefficient.split('.')[1]?.length ?? 0) - Number(exponent);
}

function normalizeDisplay(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function coerceNumber(value: unknown, parseValue?: (value: string) => number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value);
  const next = parseValue ? parseValue(text) : Number(text);
  return Number.isFinite(next) ? next : null;
}

BsNumberInputControl.displayName = "BsNumberInputControl";
export default BsNumberInputControl;
