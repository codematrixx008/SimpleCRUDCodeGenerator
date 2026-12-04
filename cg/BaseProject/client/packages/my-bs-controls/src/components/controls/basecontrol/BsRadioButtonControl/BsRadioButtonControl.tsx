import { useBsControlBinding, type BsFieldBindingProps } from "../BsCommon/BsFormBinding";
import React, { ChangeEvent, CSSProperties, FocusEvent,
    forwardRef, InputHTMLAttributes, KeyboardEvent,
    ReactNode, useRef, useState, } from "react";
import "./BsRadioButtonControl.css";
import { useBsControlDefaults } from "../BsCommon/BsControlConfig";
// Simple className combiner to avoid external deps
function cx(...args: Array<string | false | null | undefined>): string {
    return args.filter(Boolean).join(" ");
}
// Types
export type RadioSize = "sm" | "md" | "lg";
export type RadioVariant = "primary" | "secondary" | "success" | "warning" | "error";
export type LabelPlacement = "left" | "right" | "top" | "bottom";
// Props
export interface BsRadioButtonControlProps extends BsFieldBindingProps, Omit<InputHTMLAttributes<HTMLInputElement>,
    "size" | "type" | "onChange"> {
    fieldName?: string;
    showErrorMessages?: boolean;
    onFieldBlur?: (fieldName: string) => void;
    size?: RadioSize;
    variant?: RadioVariant;
    fullWidth?: boolean;
    labelPlacement?: LabelPlacement;
    disabled?: boolean;
    readOnly?: boolean;
    required?: boolean;
    invalid?: boolean;
    label?: ReactNode;
    description?: string;
    helpText?: string;
    errorText?: string;
    // Accessibility / Testing
    ariaLabel?: string;
    dataTestId?: string;
    onValueChange?: (checked: boolean, value?: string | number | readonly string[]) => void;
    onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
    onFocus?: (e: FocusEvent<HTMLInputElement>) => void;
    onBlur?: (e: FocusEvent<HTMLInputElement>) => void;
    onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
    className?: string;
    style?: CSSProperties;
}
// Component
export const BsRadioButtonControl = forwardRef<HTMLInputElement,
    BsRadioButtonControlProps>(function BsRadioButtonControl(props, ref) {
    const {
    size = "md", variant = "primary", fullWidth = false,
    labelPlacement = "right", disabled = false,
    readOnly = false, required = false, invalid = false,
    label, description, helpText, errorText, fieldName, showErrorMessages, onFieldBlur,
// A11y / Testing
ariaLabel, dataTestId, onValueChange, onChange,
    onFocus, onBlur, onKeyDown, checked, defaultChecked,
    name, value, id, className, style, ...rest } = useBsControlBinding(props, "radio");
    const settings = useBsControlDefaults();
    const showError = showErrorMessages ?? settings.showErrorMessages;
    const handleFieldBoundaryBlur: React.FocusEventHandler<HTMLDivElement> = event => {
      if (!event.currentTarget.contains(event.relatedTarget) && fieldName)
        (onFieldBlur ?? settings.onFieldBlur)?.(fieldName);
    };
    // IDs
    const inputId = id!;
    // Refs
    const inputRef = useRef<HTMLInputElement | null>(null);
    const mergedRef = (node: HTMLInputElement | null) => {
        inputRef.current = node;
        if (typeof ref === "function")
            ref(node);
        else if (ref)
            (ref as React.MutableRefObject<HTMLInputElement | null>).current = node;
    };
    // Local state
    const [isFocused, setIsFocused] = useState(false);
    const [isHovered, setIsHovered] = useState(false);
    const hasError = invalid || !!errorText;
    // Handlers
    const handleFocus = (e: FocusEvent<HTMLInputElement>) => {
        setIsFocused(true);
        onFocus?.(e);
    };
    const handleBlur = (e: FocusEvent<HTMLInputElement>) => {
        setIsFocused(false);
        onBlur?.(e);
    };
    const handleMouseEnter = () => setIsHovered(true);
    const handleMouseLeave = () => setIsHovered(false);
    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
        if (readOnly) {
            e.preventDefault();
            return;
        }
        if (e.target.checked)
            onValueChange?.(true, value);
        onChange?.(e);
    };
    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        onKeyDown?.(e);
        if (e.defaultPrevented || e.nativeEvent.isComposing) return;
        if (readOnly || disabled) {
            if (e.key === " " || e.key === "Enter" || e.key.startsWith("Arrow")) e.preventDefault();
            return;
        }
        if (e.key === "Enter") {
            e.preventDefault();
            if (!e.repeat && !inputRef.current?.checked) inputRef.current?.click();
        }
    };
    const handleClickReadOnly: React.MouseEventHandler<HTMLInputElement> = (e) => {
        rest.onClick?.(e);
        if (readOnly) {
            e.preventDefault();
            e.stopPropagation();
        }
    };
    // aria-describedby: description + (error OR help)
    const describedByIds = [
        description && `${inputId}-description`,
        showError && errorText ? `${inputId}-error` : helpText && !hasError && `${inputId}-help`
    ].filter(Boolean);
    const describedBy = describedByIds.length ? describedByIds.join(" ") : undefined;
    // Classes
    const containerClasses = cx("bs-radio-container",
        `bs-radio-${size}`, `bs-radio-${variant}`,
        fullWidth && "bs-radio-full-width", disabled && "bs-radio-disabled",
        readOnly && "bs-radio-readonly", hasError && "bs-radio-error",
        isFocused && "bs-radio-focused", isHovered && "bs-radio-hovered",
        className);
    const wrapperClasses = cx("bs-radio-wrapper", `bs-radio-label-${labelPlacement}`);
    // Render
    return (<div className={containerClasses} style={
        style} data-field={fieldName} onBlur={handleFieldBoundaryBlur} onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave} data-testid={
        dataTestId || "bs-radio-container"}>
        <div className={wrapperClasses} data-testid="bs-radio-wrapper">
          <input data-testid="bs-radio-input" ref={
              mergedRef} id={inputId} name={name ?? fieldName}
              type="radio" value={value} checked={
              checked} defaultChecked={defaultChecked}
              disabled={disabled} readOnly={readOnly}
              required={required} aria-invalid={
              hasError ? "true" : undefined} className="bs-radio-input" aria-describedby={
              describedBy} aria-label={ariaLabel}
              onFocus={handleFocus} onBlur={handleBlur}
              onChange={handleChange} onKeyDown={
              handleKeyDown}
              {...rest} onClick={handleClickReadOnly}/>
          <span className="bs-radio-visual" aria-hidden="true">
            <span className="bs-radio-dot"/>
          </span>
          <div className="bs-radio-content">
            {label && (<label id={`${inputId}-label`} className="bs-radio-label" htmlFor={inputId} data-testid="bs-radio-label">
                {label}
                {required && (<span className="bs-radio-required" aria-hidden="true" data-testid="bs-radio-required">
                    *
                  </span>)}
              </label>)}
            {description && (<div id={`${inputId}-description`}
                className="bs-radio-description" data-testid="bs-radio-description">
                {description}
              </div>)}
          </div>
        </div>
        {(helpText || (showError && errorText)) && (<div className="bs-radio-messages">
            {helpText && !hasError && (<div id={
                `${inputId}-help`} className="bs-radio-help-text" data-testid="bs-radio-help">
                {helpText}
              </div>)}
            {showError && errorText && (<div id={`${inputId}-error`} className="bs-radio-error-text" data-testid="bs-radio-error">
                {errorText}
              </div>)}
          </div>)}
      </div>);
});
BsRadioButtonControl.displayName = "BsRadioButtonControl";
