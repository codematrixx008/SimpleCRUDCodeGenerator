import { handleBsFieldEnter, type BsKeyboardOptions } from "../BsCommon/BsKeyboard";
import { BsClearInputButton, BsInputAffixes, dispatchBsInputClear } from "../BsCommon/BsInputAffixes";
import { useBsControlBinding } from "../BsCommon/BsFormBinding";
import React, { forwardRef, InputHTMLAttributes, useEffect, useMemo, useRef, useState, } from "react";
import clsx from "clsx";
import "./BsInputControl.css";
import { BsCommonProps, BsFieldChromeProps, useBsControlDefaults,
    BsFieldChrome, containerStyle, sizePad, fieldTone }
    from "../BsCommon";
export type BsInputVariant = "outline" | "filled" | "underline";
export type BsInputTone = "primary" | "success" | "warning" | "error";
export type BsInputControlProps = BsCommonProps & BsFieldChromeProps & Pick<BsKeyboardOptions, "enterKeyBehavior" | "escapeClearsValue"> & Omit<InputHTMLAttributes<HTMLInputElement>,
    "size" | "onChange"> & {
    /** Optional: used for dirty tracking across edits */
    initialValue?: any;
    onDirtyChange?: (isDirty: boolean) => void;
    /** Same signature as native input */
    onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
    /** Visual variants that map to your bs-input-* classes */
    variant?: BsInputVariant;
    rounded?: boolean;
    /** Tone: affects focus styling */
    tone?: BsInputTone;
    /** Icon slots */
    prefixIcon?: React.ReactNode;
    suffixIcon?: React.ReactNode;
    /** Addons (text/node inside the control chrome) */
    prefix?: React.ReactNode;
    suffix?: React.ReactNode;
    /** Accessibility/testing */
    ariaLabel?: string;
    dataTestId?: string;
    /** Clear handling (typically for search fields) */
    clearable?: boolean;
    onClear?: () => void;
    /** Fire when user presses Enter */
    onEnterPress?: (value: string) => void;
    /** Optional: show a count indicator */
    showCount?: boolean;
    maxCount?: number;
    /** Optional success state + message (wrapper renders successText) */
    valid?: boolean;
};
export const BsInputControl = forwardRef<HTMLInputElement, BsInputControlProps>(function BsInputControl(props, ref) {
    props = useBsControlBinding(props, "text");
    const d = useBsControlDefaults();
    const {
    // defaults from context
    size = d.size, layout = d.layout, floatingLabel = d.floatingLabel,
        labelColClassName = d.labelColClassName,
        controlColClassName = d.controlColClassName,
        reserveMessageSpace = d.reserveMessageSpace,
    // BsCommonProps
    disabled, invalid, fullWidth, hint, rtlEnabled, visible = true, width, height,
    // Chrome props
    className, id, label, helpText, errorText, successText, required, profileField, fieldName, fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur, style,
    // Extra props
    initialValue, onDirtyChange, variant = "outline",
        rounded, tone = "primary", prefixIcon,
        suffixIcon, prefix, suffix, ariaLabel,
        dataTestId, clearable = true, onClear, onEnterPress,
        showCount, maxCount, valid,
    // Input props
    value, onChange, placeholder, type = "text", autoComplete, onKeyDown, enterKeyBehavior = d.enterKeyBehavior, escapeClearsValue = d.escapeClearsValue, ...rest } = props;
    const isControlled = typeof value !== "undefined";
    const initialRef = useRef<any>(initialValue);
    const [localValue, setLocalValue] = useState<string>(() => normalize(isControlled ? value : initialValue));
    // Keep local state in sync if controlled
    // useEffect(() => {
    //   if (isControlled) setLocalValue(normalize(value));
    // }, [value, isControlled]);
    // Reset local state if initialValue changes (uncontrolled)
    useEffect(() => {
        if (!isControlled && initialRef.current !== initialValue) {
            initialRef.current = initialValue;
            setLocalValue(normalize(initialValue));
        }
    }, [
        initialValue, isControlled
    ]);
    const computedValue = isControlled ? normalize(value) : localValue;
    const isInvalid = Boolean(invalid || errorText);
    // Bootstrap floating label needs placeholder to exist
    const effectivePlaceholder = useMemo(() => {
        if (floatingLabel)
            return placeholder ?? " ";
        return placeholder;
    }, [
        floatingLabel, placeholder
    ]);
    const updateDirty = (nextValue: string) => {
        const a = String(normalize(nextValue) ?? "");
        const b = String(normalize(initialValue) ?? "");
        onDirtyChange?.(a !== b);
    };
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const next = e.target.value;
        if (!isControlled)
            setLocalValue(next);
        onChange?.(e);
        updateDirty(next);
    };
    useEffect(() => {
        updateDirty(computedValue);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        computedValue, initialValue
    ]);
    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        onKeyDown?.(e);
        if (e.defaultPrevented || e.nativeEvent.isComposing || disabled || rest.readOnly)
            return;
        if (type === "number" && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            return;
        }
        if (e.key === "Escape" && escapeClearsValue && canClear) {
            e.preventDefault();
            e.stopPropagation();
            handleClear(e.currentTarget);
            return;
        }
        if (e.key === "Enter") {
            if (e.repeat && enterKeyBehavior !== "default") { e.preventDefault(); return; }
            onEnterPress?.(computedValue);
            handleBsFieldEnter(e, enterKeyBehavior);
        }
    };
    const canClear = Boolean(clearable && !disabled && !rest.readOnly && computedValue);
    const handleClear: React.ComponentProps<typeof BsClearInputButton>['onClear'] = field => {
        if (!canClear)
            return;
        if (!onClear && field) {
            dispatchBsInputClear(field);
            return;
        }
        onClear?.();
        if (!isControlled) {
            setLocalValue("");
        }
        updateDirty("");
    };
    if (visible === false)
        return null;
    return (<BsFieldChrome id={id} label={label} profileField={profileField} fieldName={fieldName}
        fieldClassName={fieldClassName} fieldLabelClassName={fieldLabelClassName}
        showErrorMessages={showErrorMessages} onFieldBlur={onFieldBlur}
        helpText={helpText} errorText={errorText}
        successText={successText} required={required}
        reserveMessageSpace={reserveMessageSpace}
        className={clsx("bs-field", fullWidth && "w-100")}
        style={{
        ...containerStyle({
            width, height, rtlEnabled, fullWidth
        }), ...style
    }} layout={layout} floatingLabel={floatingLabel}
        labelColClassName={labelColClassName} controlColClassName={
        controlColClassName}>
        <div className={clsx("bs-input", size && `bs-input-${size}`,
            variant && `bs-input-${variant}`, rounded && "bs-input-rounded",
            `bs-input-tone-${tone}`, (prefixIcon || prefix) && "bs-input-has-prefix",
            (suffixIcon || suffix || canClear) && "bs-input-has-suffix",
            isInvalid && "bs-input-error", !isInvalid && valid && "bs-input-success",
            disabled && "bs-input-disabled", rest.readOnly && "bs-input-readonly")}
            >
          {prefix ? <span className="bs-input-addon bs-input-addon-prefix">{prefix}</span> : null}

          <div className="bs-affix-frame bs-input-editor">
            {prefixIcon && <BsInputAffixes side="start"><span className="bs-input-prefix">{prefixIcon}</span></BsInputAffixes>}
            <input autoComplete={autoComplete} ref={ref} id={id} name={rest.name ?? fieldName} min={0} type={
                type} title={hint} disabled={disabled}
                className={clsx("form-control", "bs-input-field", "bs-affix-field",
                sizePad(size), fieldTone(isInvalid),
                valid && !isInvalid && "is-valid",
                className)} onWheel={(e) => {
              if (type === "number") { // prevent mouse wheel increment for number input
                  e.currentTarget.blur(); // blur input to stop value change
              }
          }} aria-invalid={isInvalid || undefined}
              aria-describedby={id ? `${id}-desc` : undefined}
              value={computedValue} placeholder={
              effectivePlaceholder} onChange={handleChange}
              onKeyDown={handleKeyDown} aria-label={
              ariaLabel} data-testid={dataTestId}
              {...rest}/>

            {(suffixIcon || canClear) && <BsInputAffixes side="end">
              {suffixIcon && <span className="bs-input-suffix">{suffixIcon}</span>}
              {canClear && <BsClearInputButton skipTab className="bs-input-clear"
                onClear={handleClear} label={`Clear ${label || ariaLabel || id || 'input'}`} />}
            </BsInputAffixes>}
          </div>

          {suffix ? (<span className="bs-input-addon bs-input-addon-suffix">{suffix}</span>) : null}

          {showCount ? (<div className="bs-input-count small text-body-secondary">
              {computedValue.length}
              {typeof maxCount === "number" ? `/${maxCount}` : ""}
            </div>) : null}

        </div>
      </BsFieldChrome>);
});
function normalize(v: any): string {
    if (v === null || v === undefined)
        return "";
    if (v instanceof Date)
        return v.toISOString();
    return String(v);
}
export default BsInputControl;
