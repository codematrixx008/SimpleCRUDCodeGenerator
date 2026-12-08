import { BsTemporalInput } from '../BsDateTimeInputControl/BsTemporalInput';
import type { ValueFormat } from '../../shared/temporalFormatting';
import { useBsControlBinding, bsFieldA11y } from "../BsCommon/BsFormBinding";
import { forwardRef, InputHTMLAttributes,
    useEffect, useMemo, useRef, useState, FocusEvent,
    KeyboardEvent, ReactNode, } from "react";
import clsx from "clsx";
import { BsCommonProps, BsFieldChromeProps, BsFieldChrome,
    containerStyle, fieldTone, sizePad, useBsControlDefaults,
    } from "../BsCommon";
import "./BsDateInputControl.css";
export type BsDateVariant = "outline" | "filled" | "underline";
export type BsDateTone = "primary" | "success" | "warning" | "error";
type DateLike = Date | string | null | undefined;
export type BsDateInputControlProps = BsCommonProps & BsFieldChromeProps & Omit<InputHTMLAttributes<HTMLInputElement>,
    "size" | "type" | "value" | "defaultValue" | "onChange"> & {
    /** Domain-friendly: allow Date or ISO string (yyyy-mm-dd) */
    value?: Date | string | null;
    defaultValue?: Date | string | null;
    /** Optional: used for dirty tracking */
    initialValue?: Date | string | null;
    format?: ValueFormat;
    onInvalidInput?: (message: string) => void;
    onDirtyChange?: (isDirty: boolean) => void;
    /** Visual */
    variant?: BsDateVariant;
    tone?: BsDateTone;
    rounded?: boolean;
    /** Icons */
    prefixIcon?: ReactNode;
    suffixIcon?: ReactNode;
    /** Clear handling */
    clearable?: boolean;
    onClear?: () => void;
    /** Calendar icon affordance */
    showCalendarIcon?: boolean;
    /** Date constraints (native min/max) */
    minDate?: Date;
    maxDate?: Date;
    /** Additional constraints (validated, not enforced by native input) */
    excludeDates?: Date[];
    includeDates?: Date[];
    filterDate?: (date: Date) => boolean;
    /** Validation */
    valid?: boolean;
    /** Callback returns both domain value and ISO string (yyyy-mm-dd) */
    onValueChange?: (date: Date | null, formattedValue: string) => void;
};
export const BsDateInputControl = forwardRef<HTMLInputElement,
    BsDateInputControlProps>(function BsDateInputControl(props,
    ref) {
    props = useBsControlBinding(props, "date");
    const automatic = Boolean((props as any).__bsValidationActive);
    delete (props as any).__bsValidationActive;
    const d = useBsControlDefaults();
    const {
    // defaults from context
    size = d.size, layout = d.layout, floatingLabel = d.floatingLabel,
        labelColClassName = d.labelColClassName,
        controlColClassName = d.controlColClassName,
        reserveMessageSpace = d.reserveMessageSpace,
        variant = "outline", tone = "primary",
        rounded,
    // BsCommonProps
    disabled, invalid, fullWidth, hint, rtlEnabled, visible = true, width, height,
    // Chrome props
    className, id, label, helpText, errorText, successText, required, profileField, fieldName, fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur, style,
    // Domain/dirty tracking
    value, defaultValue, initialValue, onDirtyChange,
    // Visual props
    prefixIcon, suffixIcon, clearable = true, onClear, showCalendarIcon = true, valid,
    // Constraints
    minDate, maxDate, excludeDates, includeDates, filterDate,
    // Callbacks / input props
    onValueChange, onInvalidInput, format, onFocus, onBlur, placeholder, ...rest } = props;
    const isControlled = typeof value !== "undefined";
    // Normalize any Date|string|null into ISO string for input[type=date]
    const baselineISO = useMemo(() => toISODateAny(initialValue ?? defaultValue ?? null), [
        initialValue, defaultValue
    ]);
    const initialIsoRef = useRef<string>(baselineISO);
    const [localISO, setLocalISO] = useState<string>(() => toISODateAny(isControlled ? value ?? null : initialValue ?? defaultValue ?? null));
    // Sync when controlled
    useEffect(() => {
        if (isControlled)
            setLocalISO(toISODateAny(value ?? null));
    }, [
        isControlled, value
    ]);
    // Reset local when initialValue/defaultValue changes (uncontrolled)
    useEffect(() => {
        if (!isControlled) {
            const nextInitISO = toISODateAny(initialValue ?? defaultValue ?? null);
            if (initialIsoRef.current !== nextInitISO) {
                initialIsoRef.current = nextInitISO;
                setLocalISO(nextInitISO);
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        initialValue, defaultValue, isControlled
    ]);
    const computedISO = isControlled ? toISODateAny(value ?? null) : localISO;
    // Parse ISO string to Date|null (local date, no TZ drift)
    const currentDate = useMemo(() => fromISODate(computedISO), [
        computedISO
    ]);
    const validateDate = useMemo(() => {
        if (automatic) return { isValid: true as const };
        const date = currentDate;
        if (!date)
            return {
                isValid: true as const
            };
        if (minDate && date < stripTime(minDate)) {
            return {
                isValid: false as const,
                message: `Date must be after ${minDate.toLocaleDateString()}`
            };
        }
        if (maxDate && date > stripTime(maxDate)) {
            return {
                isValid: false as const,
                message: `Date must be before ${maxDate.toLocaleDateString()}`
            };
        }
        if (excludeDates && excludeDates.some((d) => sameDay(d, date))) {
            return {
                isValid: false as const, message: "This date is not allowed"
            };
        }
        if (includeDates && !includeDates.some((d) => sameDay(d, date))) {
            return {
                isValid: false as const, message: "This date is not available"
            };
        }
        if (filterDate && !filterDate(date)) {
            return {
                isValid: false as const, message: "This date is filtered out"
            };
        }
        return {
            isValid: true as const
        };
    }, [
        automatic, currentDate, minDate, maxDate, excludeDates, includeDates, filterDate
    ]);
    const mergedErrorText = !validateDate.isValid
        ? validateDate.message ?? "Invalid date"
        : errorText;
    const isInvalid = Boolean(invalid || mergedErrorText);
    const updateDirty = (nextISO: string) => {
        const a = nextISO ?? "";
        const b = toISODateAny(initialValue ?? defaultValue ?? null);
        onDirtyChange?.(a !== b);
    };
    useEffect(() => {
        updateDirty(computedISO);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        computedISO, initialValue, defaultValue
    ]);
    const handleFocus = (e: FocusEvent<HTMLInputElement>) => onFocus?.(e);
    const handleBlur = (e: FocusEvent<HTMLInputElement>) => onBlur?.(e);
    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        rest.onKeyDown?.(e);
    };
    const handleChange = (nextISO: string) => {
        if (!isControlled)
            setLocalISO(nextISO);
        const nextDate = fromISODate(nextISO);
        onValueChange?.(nextDate, nextISO);
        updateDirty(nextISO);
    };
    const handleClear = () => {
        onClear?.();
        if (!isControlled)
            setLocalISO("");
        onValueChange?.(null, "");
        updateDirty("");
    };
    // Bootstrap floating label requires placeholder to exist
    const effectivePlaceholder = useMemo(() => {
        if (floatingLabel)
            return placeholder ?? " ";
        return placeholder;
    }, [
        floatingLabel, placeholder
    ]);
    if (visible === false)
        return null;
    return (<BsFieldChrome id={id} label={label} profileField={profileField} fieldName={fieldName}
        fieldClassName={fieldClassName} fieldLabelClassName={fieldLabelClassName}
        showErrorMessages={showErrorMessages} onFieldBlur={onFieldBlur}
        helpText={helpText} errorText={mergedErrorText}
        successText={successText} required={required}
        reserveMessageSpace={reserveMessageSpace}
        className={clsx("bs-field", fullWidth && "w-100")}
        style={{
        ...containerStyle({
            width, height, rtlEnabled, fullWidth
        }), ...style
    }} layout={layout} floatingLabel={floatingLabel}
        labelColClassName={labelColClassName} controlColClassName={
        controlColClassName} size={size}>
        <div className={clsx("bs-date", size && `bs-date-${size}`,
            variant && `bs-date-${variant}`, rounded && "bs-date-rounded",
            `bs-date-tone-${tone}`,
            isInvalid && "bs-date-error", !isInvalid && valid && "bs-date-success",
            disabled && "bs-date-disabled", rest.readOnly && "bs-date-readonly")}
            >
          <BsTemporalInput kind="date" format={format} ref={ref} showPicker={showCalendarIcon}
            prefix={prefixIcon} suffix={suffixIcon}
            clear={clearable ? { onClear: handleClear, label: `Clear ${label || id || 'date'}` } : undefined}
     id={id} name={rest.name ?? fieldName} title={hint} disabled={
         disabled} className={clsx("form-control",
         "bs-date-field", sizePad(size), fieldTone(isInvalid),
         valid && !isInvalid && "is-valid",
         className)} aria-invalid={isInvalid || undefined}
         aria-describedby={id ? `${id}-desc` : undefined}
         value={computedISO} placeholder={effectivePlaceholder}
         min={minDate ? toISODateAny(minDate) : undefined}
         max={maxDate ? toISODateAny(maxDate) : undefined}
         onFocus={handleFocus} onBlur={handleBlur}
         onValueChange={handleChange} onInvalidInput={onInvalidInput} onKeyDown={handleKeyDown}
         {...rest} {...bsFieldA11y({ ...props, errorText: mergedErrorText }, id!, d)}/>

        </div>
      </BsFieldChrome>);
});
/** Accept Date | ISO string | null and return yyyy-mm-dd */
function toISODateAny(v: DateLike): string {
    if (!v)
        return "";
    if (v instanceof Date)
        return toISODate(v);
    if (typeof v === "string")
        return normalizeISODateString(v);
    return "";
}
/** Convert Date -> yyyy-mm-dd (local date, no TZ drift) */
function toISODate(date: Date): string {
    const d = stripTime(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}
/** Normalize incoming strings:
 * - accepts yyyy-mm-dd
 * - accepts full ISO (2025-12-13T00:00:00Z) and extracts date part
 */
function normalizeISODateString(s: string): string {
    const v = String(s).trim();
    if (!v)
        return "";
    // If full ISO, take date part
    const datePart = v.includes("T") ? v.split("T")[0] : v;
    // Must match yyyy-mm-dd
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart))
        return "";
    return datePart;
}
/** yyyy-mm-dd -> Date (local), or null */
function fromISODate(iso: string): Date | null {
    if (!iso)
        return null;
    const norm = normalizeISODateString(iso);
    if (!norm)
        return null;
    const [y, m, d] = norm.split("-").map(Number);
    if (!y || !m || !d)
        return null;
    return new Date(y, m - 1, d);
}
function stripTime(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
function sameDay(a: Date, b: Date): boolean {
    return (a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate());
}
export default BsDateInputControl;
