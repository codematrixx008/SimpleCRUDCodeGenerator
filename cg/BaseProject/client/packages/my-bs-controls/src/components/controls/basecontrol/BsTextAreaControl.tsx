import { useBsControlBinding } from "./BsCommon/BsFormBinding";
import React, { forwardRef, TextareaHTMLAttributes, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { useBsMessages } from "../../../localization/BsMessagesProvider";
import { formatBsJson } from "../shared/jsonFormat";
import { BsClearInputButton, BsInputAffixes, dispatchBsInputClear, dispatchBsInputValue } from "./BsCommon/BsInputAffixes";
import { BsCommonProps, fieldBase, fieldTone, containerStyle, BsFieldChrome, BsFieldChromeProps, } from "./BsCommon";
export type BsTextAreaControlProps = BsCommonProps & BsFieldChromeProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>,
    "size"> & {
    initialValue?: any;
    clearable?: boolean;
    onClear?: () => void;
    onDirtyChange?: (isDirty: boolean) => void;
};
export const BsTextAreaControl = forwardRef<HTMLTextAreaElement,
    BsTextAreaControlProps>(function BsTextAreaControl(props,
    ref) {
    const resolved = useBsControlBinding(props, "text", "textarea") as BsTextAreaControlProps & {
        jsonEditor?: true;
    };
    const { disabled, invalid, fullWidth, hint,
        rtlEnabled, visible = true, width, height,
        className, id, label, helpText, errorText,
        required, style, rows = 4, initialValue,
        profileField, fieldName, fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur,
        onDirtyChange, value, onChange, clearable = true, onClear, jsonEditor, autoComplete, ...rest }
        = resolved;
    const text = useBsMessages();
    const textareaFrame = useRef<HTMLDivElement>(null);
    const [formatErrorValue, setFormatErrorValue] = useState<string>();
    const formatErrorId = id + "-json-format-error";
    // Determine controlled mode
    const isControlled = typeof value !== "undefined";
    const initialRef = useRef<any>(initialValue);
    // local state for uncontrolled usage
    const [localValue, setLocalValue] = useState<string>(isControlled ? String(value ?? "") : initialValue != null ? String(initialValue) : "");
    // sync when controlled value changes
    useEffect(() => {
        if (isControlled) {
            setLocalValue(String(value ?? ""));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        value
    ]);
    // if uncontrolled and initialValue changes, update only when it truly changes
    useEffect(() => {
        if (!isControlled && initialRef.current !== initialValue) {
            initialRef.current = initialValue;
            setLocalValue(initialValue != null ? String(initialValue) : "");
        }
    }, [
        initialValue, isControlled
    ]);
    // emit dirty when effective value or initialValue changes
    useEffect(() => {
        const effective = isControlled ? (value ?? "") : localValue;
        const isDirty = !isEqual(effective, initialValue ?? "");
        if (typeof onDirtyChange === "function") {
            try {
                onDirtyChange(isDirty);
            }
            catch {
                // swallow parent callback errors to avoid breaking the control
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        value, localValue, initialValue, isControlled, onDirtyChange
    ]);
    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const next = e.target.value;
        setFormatErrorValue(undefined);
        if (!isControlled)
            setLocalValue(next);
        if (onChange) {
            // preserve parent's expected signature
            (onChange as any)(e);
        }
        // immediately emit dirty change for responsiveness
        const effective = isControlled ? (value ?? "") : next;
        const isDirty = !isEqual(effective, initialValue ?? "");
        try {
            onDirtyChange?.(isDirty);
        }
        catch {
            // ignore
        }
    };
    const displayValue = isControlled ? String(value ?? "") : localValue;
    const formatError = jsonEditor && formatErrorValue === displayValue && !errorText;
    const canClear = clearable && !disabled && !rest.readOnly && displayValue !== "";
    // safe early return after hooks
    if (visible === false)
        return null;
    return (<BsFieldChrome id={id} label={label} profileField={profileField}
        fieldName={fieldName} fieldClassName={fieldClassName}
        fieldLabelClassName={fieldLabelClassName}
        showErrorMessages={showErrorMessages} onFieldBlur={onFieldBlur}
        helpText={helpText} errorText={errorText}
        required={required} className={fullWidth ? "w-full" : undefined}
        style={{
        ...containerStyle({
            width, height, rtlEnabled, fullWidth
        }), ...style
    }}>
        <div ref={textareaFrame} className="bs-affix-frame bs-textarea-frame">
          <textarea autoComplete={autoComplete} ref={ref} id={id} name={rest.name ?? fieldName} title={hint}
            disabled={disabled} aria-invalid={
            invalid || formatError || undefined} rows={rows} className={
            clsx("ui-control w-full px-3 py-2 form-control bs-input-field bs-affix-field",
            fieldBase, fieldTone(invalid, disabled),
            className)} value={displayValue}
            onChange={handleChange} {...rest}
            aria-describedby={[rest["aria-describedby"], formatError ? formatErrorId : undefined].filter(Boolean).join(" ") || undefined}/>
          {canClear && <BsInputAffixes side="end">
            <BsClearInputButton skipTab className="bs-textarea-clear" label={'Clear ' + (label || fieldName || 'input')}
              onClear={field => {
                if (onClear) {
                  onClear();
                  if (!isControlled) setLocalValue("");
                } else if (field) {
                  dispatchBsInputClear(field);
                }
              }} />
          </BsInputAffixes>}
        </div>
        {jsonEditor && (
          <div className="mt-1">
            <button type="button" className="btn btn-outline-secondary btn-sm"
              disabled={disabled || rest.readOnly || !displayValue.trim()}
              onClick={() => {
                const next = formatBsJson(displayValue);
                if (next === undefined) {
                  setFormatErrorValue(displayValue);
                  return;
                }
                const input = textareaFrame.current?.querySelector("textarea");
                if (input && next !== displayValue) dispatchBsInputValue(input, next);
              }}>
              {text("FormatJson", "Format JSON")}
            </button>
            {formatError && <p id={formatErrorId} className="text-danger small mb-0" role="alert">
              {text("InvalidJsonInput", "Enter a valid JSON object or array.")}
            </p>}
          </div>
        )}
      </BsFieldChrome>);
});
function isEqual(a: any, b: any): boolean {
    if (a === b)
        return true;
    if (a == null && b == null)
        return true;
    if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length)
            return false;
        for (let i = 0; i < a.length; i++) {
            if (!isEqual(a[i], b[i]))
                return false;
        }
        return true;
    }
    if (a instanceof Date || b instanceof Date) {
        const da = a instanceof Date ? a.toISOString() : a;
        const db = b instanceof Date ? b.toISOString() : b;
        return da === db;
    }
    if (typeof a === "object" && typeof b === "object") {
        try {
            return JSON.stringify(a) === JSON.stringify(b);
        }
        catch {
            return false;
        }
    }
    return String(a) === String(b);
}
export default BsTextAreaControl;
