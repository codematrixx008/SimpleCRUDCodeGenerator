import { useBsControlBinding } from "../BsCommon/BsFormBinding";
import React, { forwardRef, SelectHTMLAttributes, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { BsCommonProps, BsFieldChromeProps, BsFieldChrome,
    containerStyle, fieldTone, sizePadSelect }
    from "../BsCommon/BsCommon";
import { useBsControlDefaults } from "../BsCommon/BsControlConfig";
import * as BsIcons from "react-icons/bs";
const { BsThreeDotsVertical } = BsIcons as unknown as {
    [key: string]: React.FC<any>;
};
import "./BsSelectControl.css";
import { BsClearInputButton, BsInputAffixes, dispatchBsInputClear } from "../BsCommon/BsInputAffixes";
export type SelectOption = {
    label: string;
    value: string | number;
    id: number;
    disabled?: boolean;
};
export type BsSelectControlProps = BsCommonProps & BsFieldChromeProps & Omit<SelectHTMLAttributes<HTMLSelectElement>,
    "size" | "value" | "onChange"> & {
    options: SelectOption[];
    value?: any;
    initialValue?: any;
    onDirtyChange?: (isDirty: boolean) => void;
    onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
    onDropdownCrudClick?: () => void;
    trailingAction?: React.ReactNode;
    clearable?: boolean;
    readOnly?: boolean;
    deleteClearsSelection?: boolean;
};
export const BsSelectControl = forwardRef<HTMLSelectElement,
    BsSelectControlProps>(function BsSelectControl(props,
    ref) {
    props = useBsControlBinding(props, "selection");
    const d = useBsControlDefaults();
    const { size = d.size, disabled, readOnly, invalid, fullWidth,
        hint, rtlEnabled, visible = true, width,
        height, layout, floatingLabel, labelColClassName,
        controlColClassName, className, id, label,
        helpText, errorText, required, reserveMessageSpace,
        profileField, fieldName, fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur,
        style, initialValue, onDirtyChange, value,
        onChange, options, onDropdownCrudClick, trailingAction, clearable = true,
        autoComplete, onKeyDown, deleteClearsSelection = d.deleteClearsSelection, ...rest } = props;
    const isControlled = typeof value !== "undefined";
    const initialRef = useRef<any>(initialValue);
    const onDirtyChangeRef = useRef(onDirtyChange);
    const [localValue, setLocalValue] = useState<any>(isControlled ? value : initialValue ?? "");
    const locked = disabled || readOnly;
    const selected = isControlled ? value : localValue;
    const canClear = clearable && !locked && !rest.multiple && selected != null && selected !== ""
        && options.some(option => option.value === "" && !option.disabled);
    useEffect(() => {
        onDirtyChangeRef.current = onDirtyChange;
    }, [onDirtyChange]);
    useEffect(() => { if (isControlled)
        setLocalValue(value); }, [
        value, isControlled
    ]);
    useEffect(() => {
        if (!isControlled && initialRef.current !== initialValue) {
            initialRef.current = initialValue;
            setLocalValue(initialValue ?? "");
        }
    }, [
        initialValue, isControlled
    ]);
    const isInvalid = Boolean(invalid || errorText);
    const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const next = e.target.value;
        if (!isControlled)
            setLocalValue(next);
        onChange?.(e);
        const effective = isControlled ? value : next;
        onDirtyChange?.(String(effective ?? "") !== String(initialValue ?? ""));
    };
    useEffect(() => {
        const effective = isControlled ? value : localValue;
        onDirtyChangeRef.current?.(String(effective ?? "") !== String(initialValue ?? ""));
    }, [
        value, localValue, initialValue, isControlled
    ]);
    if (visible === false)
        return null;
    return (<BsFieldChrome id={id} label={label} profileField={profileField}
        fieldName={fieldName} fieldClassName={fieldClassName}
        fieldLabelClassName={fieldLabelClassName}
        showErrorMessages={showErrorMessages} onFieldBlur={onFieldBlur}
        helpText={helpText} errorText={errorText}
        required={required} reserveMessageSpace={
        reserveMessageSpace} className={clsx(fullWidth ? "w-100" : undefined)}
        style={{
        ...containerStyle({
            width, height, rtlEnabled, fullWidth
        }), ...style
    }} layout={layout} floatingLabel={floatingLabel}
        labelColClassName={labelColClassName} controlColClassName={
        controlColClassName}>
      <div className="bs-select-frame">
        <div className="bs-affix-frame bs-select-input">
        <select autoComplete={autoComplete} ref={ref} id={id} name={rest.name ?? fieldName} title={hint}
            disabled={locked} className={clsx("form-select bs-affix-field",
            sizePadSelect(size), fieldTone(isInvalid),
            className)} aria-invalid={isInvalid || undefined}
            aria-describedby={id ? `${id}-desc` : undefined}
            value={isControlled ? value : localValue}
            onChange={handleChange} {...rest} onKeyDown={event => {
              onKeyDown?.(event);
              if (!event.defaultPrevented && !event.nativeEvent.isComposing && canClear && deleteClearsSelection && (event.key === "Delete" || event.key === "Backspace")) {
                  event.preventDefault(); dispatchBsInputClear(event.currentTarget);
              }
            }}>
          {options?.map((o, idx) => (<option key={`${o.value}-${idx}`} value={String(o.value)} disabled={o.disabled}>
              {o.label}
            </option>))}
        </select>

        {canClear && <BsInputAffixes side="end">
          <BsClearInputButton skipTab={deleteClearsSelection} className="bs-select-clear" label={'Clear ' + (label || fieldName || 'selection')}
            onClear={field => { if (field) dispatchBsInputClear(field); }} />
        </BsInputAffixes>}
        </div>
        {trailingAction && <span className="bs-combobox-trailing">{trailingAction}</span>}
        {onDropdownCrudClick && !trailingAction && <span className="bs-combobox-trailing">
          <button type="button" className="bs-select-manage-btn" title="Manage options"
            disabled={locked} onClick={onDropdownCrudClick}><BsThreeDotsVertical /></button>
        </span>}
      </div>
    </BsFieldChrome>);
});
export default BsSelectControl;
