import { useBsControlBinding, type BsFieldBindingProps } from "../BsCommon/BsFormBinding";
import { useSchemaFieldHidden } from "../../../../forms/SchemaFormContext";
import React, { forwardRef, InputHTMLAttributes,
    useState, FocusEvent, ChangeEvent, KeyboardEvent,
    ReactNode, useEffect, useRef, } from "react";
import clsx from "clsx";
import "./BsCheckboxControl.css";
import { useBsControlDefaults } from "../BsCommon/BsControlConfig";
/* ================= TYPES ================= */
export type CheckboxSize = "sm" | "md" | "lg";
export type CheckboxVariant = "primary" | "secondary" | "success" | "warning" | "error";
export type CheckboxStyle = "default" | "filled" | "bordered" | "switch";
/* ================= PROPS ================= */
export interface BsCheckboxControlProps extends BsFieldBindingProps, Omit<InputHTMLAttributes<HTMLInputElement>,
    "size" | "type" | "onChange"> {
    fieldName?: string;
    showErrorMessages?: boolean;
    onFieldBlur?: (fieldName: string) => void;
    /** Dirty tracking (same pattern as BsInputControl) */
    initialValue?: boolean;
    onDirtyChange?: (isDirty: boolean) => void;
    // Layout
    size?: CheckboxSize;
    variant?: CheckboxVariant;
    styleType?: CheckboxStyle;
    fullWidth?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    // Visual
    rounded?: boolean;
    showFocusRing?: boolean;
    indeterminate?: boolean;
    // Content
    label?: ReactNode;
    helpText?: string;
    errorText?: string;
    successText?: string;
    description?: string;
    // Validation
    required?: boolean;
    invalid?: boolean;
    valid?: boolean;
    // Events
    onValueChange?: (checked: boolean, indeterminate?: boolean) => void;
    onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
    onFocus?: (e: FocusEvent<HTMLInputElement>) => void;
    onBlur?: (e: FocusEvent<HTMLInputElement>) => void;
    onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
}
/* ================= COMPONENT ================= */
export const BsCheckboxControl = forwardRef<HTMLInputElement,
    BsCheckboxControlProps>(function BsCheckboxControl(props, ref) {
    const {
    children, // existing children compatibility
fieldName, showErrorMessages, onFieldBlur,
// Dirty tracking
initialValue, onDirtyChange,
// Layout
size = "sm", variant = "primary", styleType = "default", fullWidth = false, disabled = false, readOnly = false,
// Visual
rounded = false, showFocusRing = true, indeterminate = false,
// Content
label, helpText, errorText, successText, description,
// Validation
required = false, invalid = false, valid = false,
// Events
onValueChange, onChange, onFocus, onBlur, onKeyDown,
// Native input
checked, defaultChecked, className, style, id, ...rest } = useBsControlBinding(props, "checkbox");
    const fieldHidden = useSchemaFieldHidden(fieldName);
    const settings = useBsControlDefaults();
    const showError = showErrorMessages ?? settings.showErrorMessages;
    const handleFieldBoundaryBlur: React.FocusEventHandler<HTMLDivElement> = event => {
      if (!event.currentTarget.contains(event.relatedTarget) && fieldName)
        (onFieldBlur ?? settings.onFieldBlur)?.(fieldName);
    };
    /* ================= STATE ================= */
    const isControlled = typeof checked !== "undefined";
    const initialRef = useRef<boolean>(typeof initialValue === "boolean"
        ? initialValue
        : typeof checked === "boolean"
            ? checked
            : !!defaultChecked);
    const [internalChecked, setInternalChecked] = useState<boolean>(typeof defaultChecked === "boolean" ? defaultChecked : false);
    const [isFocused, setIsFocused] = useState(false);
    const [isHovered, setIsHovered] = useState(false);
    const currentChecked = isControlled ? checked! : internalChecked;
    const currentIndeterminate = indeterminate && !currentChecked;
    /* ================= DIRTY TRACKING ================= */
    const updateDirty = (next: boolean) => {
        onDirtyChange?.(next !== initialRef.current);
    };
    useEffect(() => {
        updateDirty(currentChecked);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        currentChecked, initialValue
    ]);
    /* ================= VALIDATION ================= */
    const hasError = invalid || !!errorText;
    const hasSuccess = valid || !!successText;
    /* ================= HANDLERS ================= */
    const handleFocus = (e: FocusEvent<HTMLInputElement>) => {
        setIsFocused(true);
        onFocus?.(e);
    };
    const handleBlur = (e: FocusEvent<HTMLInputElement>) => {
        setIsFocused(false);
        onBlur?.(e);
    };
    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
        if (readOnly) {
            e.preventDefault();
            return;
        }
        const next = e.target.checked;
        if (!isControlled) {
            setInternalChecked(next);
        }
        onValueChange?.(next, indeterminate);
        onChange?.(e);
        updateDirty(next);
    };
    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        onKeyDown?.(e);
        if (e.defaultPrevented || e.nativeEvent.isComposing) return;
        if (readOnly || disabled) {
            if (e.key === " " || e.key === "Enter") e.preventDefault();
            return;
        }
        if (e.key === "Enter") {
            e.preventDefault();
            if (!e.repeat) e.currentTarget.click();
        }
    };
    const handleContainerClick = (event: React.MouseEvent<HTMLDivElement>) => {
        if ((event.target as Element).closest?.("input,label,button,a,select,textarea")) return;
        if (disabled || readOnly) return;
        event.currentTarget.querySelector<HTMLInputElement>('input[type=checkbox]')?.click();
    };
    /* ================= ID ================= */
    const inputId = id!;
    /* ================= CLASSES ================= */
    const containerClasses = clsx("bs-checkbox-container",
        `bs-checkbox-${size}`, `bs-checkbox-${variant}`,
        `bs-checkbox-${styleType}`, fullWidth && "bs-checkbox-full-width",
        disabled && "bs-checkbox-disabled", readOnly && "bs-checkbox-readonly",
        hasError && "bs-checkbox-error", hasSuccess && "bs-checkbox-success",
        isFocused && showFocusRing && "bs-checkbox-focused",
        isHovered && "bs-checkbox-hovered", rounded && "bs-checkbox-rounded",
        currentChecked && "bs-checkbox-checked",
        currentIndeterminate && "bs-checkbox-indeterminate");
    const wrapperClasses = clsx("bs-checkbox-wrapper", className);
    const labelClasses = clsx("bs-checkbox-label", required && "bs-checkbox-label-required");
    /* ================= RENDER ================= */
    return (<div className={containerClasses} style={
        style} data-field={fieldName} hidden={fieldHidden} onBlur={handleFieldBoundaryBlur} onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={handleContainerClick}>
        <div className={wrapperClasses}>
          {/* Native Input */}
          <input ref={ref} id={inputId} name={rest.name ?? fieldName} type="checkbox" role={styleType === "switch" ? "switch" : undefined} checked={
              currentChecked} disabled={disabled}
              readOnly={readOnly} required={required}
              className="bs-checkbox-input" onChange={
              handleChange} onFocus={handleFocus}
              onBlur={handleBlur} onKeyDown={handleKeyDown}
              aria-invalid={hasError} aria-describedby={
              clsx(helpText && !hasError && `${inputId}-help`,
              showError && errorText && `${inputId}-error`,
              successText && `${inputId}-success`,
              description && `${inputId}-description`)}
              {...rest} onClick={event => { rest.onClick?.(event); if (readOnly) event.preventDefault(); }}/>

          {/* Visual */}
          <span className="bs-checkbox-visual">
            {currentChecked && (<svg className="bs-checkbox-checkmark" viewBox="0 0 12 12" fill="none" stroke="currentColor">
                <path d="M10 3L4.5 8.5L2 6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>)}

            {currentIndeterminate && (<svg className="bs-checkbox-indeterminate-mark" viewBox="0 0 12 12" fill="currentColor">
                <rect x="2" y="5" width="8" height="2" rx="1"/>
              </svg>)}
          </span>

          {/* Label */}
          <div className="bs-checkbox-content">
            {label && (<label id={`${inputId}-label`} htmlFor={inputId} className={labelClasses}>
                {label}
              </label>)}

            {description && (<div id={`${inputId}-description`} className="bs-checkbox-description">
                {description}
              </div>)}
          </div>
        </div>

        {/* Messages */}
        {(helpText || (showError && errorText) || successText) && (<div className="bs-checkbox-messages">
            {helpText && !hasError && !hasSuccess && (<div id={`${inputId}-help`} className="bs-checkbox-help-text">
                {helpText}
              </div>)}

            {showError && errorText && (<div id={`${inputId}-error`} className="bs-checkbox-error-text">
                {errorText}
              </div>)}

            {successText && (<div id={`${inputId}-success`} className="bs-checkbox-success-text">
                {successText}
              </div>)}
          </div>)}
      </div>);
});
BsCheckboxControl.displayName = "BsCheckboxControl";
export default BsCheckboxControl;
