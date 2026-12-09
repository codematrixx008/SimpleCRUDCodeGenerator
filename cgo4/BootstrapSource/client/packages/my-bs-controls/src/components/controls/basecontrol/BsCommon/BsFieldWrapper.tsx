import React, { useId } from "react";
import clsx from "clsx";
import { BsFieldLayout, useBsControlDefaults } from "./BsControlConfig";
import type { BsSize } from "./BsCommon";
import { useSchemaFieldHidden } from "../../../../forms/SchemaFormContext";
/** Optional presentation for compact business forms. Maintains legacy DOM hooks without another React wrapper. */
export type BsProfileFieldOptions = {
    /** Used for the data-field selector and the inline error id. */
    name: string;
    /** Keep message visibility independent of the invalid border. */
    showErrorMessage?: boolean;
    /** Called only after focus leaves the complete control and its actions. */
    onBlur?: () => void;
    /** Comboboxes use a separate legacy shell class for their popup affordances. */
    combobox?: boolean;
    /** Optional application-specific class without coupling the BS package to a module. */
    className?: string;
    labelClassName?: string;
};

export type BsFieldWrapperProps = {
    fieldName?: string;
    showErrorMessages?: boolean;
    onFieldBlur?: (fieldName: string) => void;
    fieldClassName?: string;
    fieldLabelClassName?: string;
    comboboxChrome?: boolean;
    /** @deprecated: compatibility with pre-fieldName profile markup. */
    profileField?: BsProfileFieldOptions;
    id?: string;
    label?: React.ReactNode;
    required?: boolean;
    helpText?: React.ReactNode;
    errorText?: React.ReactNode;
    successText?: React.ReactNode;
    /** If true, reserves space under control to avoid layout shift when showing messages */
    reserveMessageSpace?: boolean;
    /** Per-field override */
    layout?: BsFieldLayout;
    /** Per-field override */
    size?: BsSize;
    labelColClassName?: string;
    controlColClassName?: string;
    /** Per-field override */
    floatingLabel?: boolean;
    className?: string;
    style?: React.CSSProperties;
    children?: React.ReactNode;
};
export function BsFieldWrapper(props: BsFieldWrapperProps) {
    const instance = useId();
    const d = useBsControlDefaults();
    const { id, label, required, helpText, errorText,
        successText, layout = d.layout, size = d.size, labelColClassName = d.labelColClassName,
        controlColClassName = d.controlColClassName,
        floatingLabel = d.floatingLabel, className,
        profileField, fieldName, onFieldBlur, showErrorMessages,
        fieldClassName, fieldLabelClassName, comboboxChrome, style, children } = props;
    const useProfile = Boolean(profileField || (fieldName && d.fieldChrome === "profile"));
    const resolvedFieldName = fieldName ?? profileField?.name;
    const fieldHidden = useSchemaFieldHidden(resolvedFieldName);
    const displayErrors = showErrorMessages ?? profileField?.showErrorMessage ?? d.showErrorMessages;
    const reserveMessageSpace = props.reserveMessageSpace ?? (useProfile ? false : d.reserveMessageSpace);
    const notifyFieldBlur = () => {
        if (resolvedFieldName) (onFieldBlur ?? d.onFieldBlur)?.(resolvedFieldName);
        profileField?.onBlur?.(); // legacy callback, only while migrating old usages
    };
    const handleGroupBlur = (event: React.FocusEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) notifyFieldBlur();
    };
    const inputId = id ?? `bs-field-wrapper-${instance}`;
    const labelId = `${inputId}-label`;
    const describedById = `${inputId}-desc`;
    const hasLabel = !!label;
    const rootClass = clsx("bs-field-wrapper",
        `bs-layout-${layout}`, `bs-size-${size}`,
        floatingLabel && "bs-floating", reserveMessageSpace && "bs-reserve-message",
        className);
    // Reproduce the compact profile field's existing DOM/CSS hooks in the BS package.
    // The owning application still determines field value, errors and save behavior.
    if (useProfile) {
        const errorId = `${inputId}-error`;
        return (<div className={clsx('profile-field', 'so-bs-pilot-field app-bs-pilot-field', `bs-profile-layout-${layout}`,
            profileField?.className, fieldClassName)}
            data-field={resolvedFieldName} hidden={fieldHidden}>
          <span id={labelId} className={clsx("field-label", profileField?.labelClassName, fieldLabelClassName)}>
            {label}{required && hasLabel && <span className="bs-field-required" aria-hidden="true"> *</span>}
          </span>
          <div className="profile-input-wrap so-bs-input-wrap app-bs-input-wrap">
            <div className={(comboboxChrome || profileField?.combobox) ? 'so-bs-combo-shell bs-combo-shell' : 'so-bs-control-shell app-bs-control-shell'}
                onBlur={handleGroupBlur}>
              <div className={rootClass} style={style}>
                <div className="bs-field-control">{children}</div>
                <div id={describedById} className="bs-field-message">
                  {!errorText && (successText ? (
                    <span className="bs-field-message-text bs-field-message-success">{successText}</span>
                  ) : helpText ? (
                    <span className="bs-field-message-text bs-field-message-help">{helpText}</span>
                  ) : null)}
                </div>
              </div>
            </div>
            {displayErrors && errorText ? (
              <div className="so-field-error bs-field-error" id={errorId} role="alert">{errorText}</div>
            ) : null}
          </div>
        </div>);
    }
    // message priority: error -> success -> help
    const message = errorText ? (displayErrors ? (<span className={clsx("bs-field-message-text", "bs-field-message-error")}>
        {errorText}
      </span>) : null) : successText ? (<span className={clsx("bs-field-message-text", "bs-field-message-success")}>
        {successText}
      </span>) : helpText ? (<span className={clsx("bs-field-message-text", "bs-field-message-help")}>
        {helpText}
      </span>) : null;
    const messageRow = (<div id={describedById}
        className={clsx("bs-field-message", reserveMessageSpace && "bs-field-message-space")}
        >
      {message}
    </div>);
    // Floating label always owns the label inside .form-floating
    const floatingControlBlock = (<div className={clsx("form-floating", !hasLabel && "bs-field-floating-no-label")}>
      {children}
      {hasLabel ? (<label id={labelId} htmlFor={inputId} className="bs-field-label bs-field-label-floating">
          <span className="bs-field-label-text">{label}</span>
          {required ? <span className="bs-field-required" aria-hidden="true">*</span> : null}
        </label>) : null}
    </div>);
    // Vertical (top label)
    const verticalControlBlock = (<>
      {hasLabel ? (<label id={labelId} htmlFor={inputId} className={clsx("bs-field-label", "bs-field-label-top")}>
          <span className="bs-field-label-text">{label}</span>
          {required ? <span className="bs-field-required" aria-hidden="true">*</span> : null}
        </label>) : null}
      {children}
    </>);
    const controlBlock = floatingLabel
        ? floatingControlBlock
        : layout === "horizontal"
            ? children
            : verticalControlBlock;
    if (layout === "horizontal") {
        return (<div className={rootClass} style={style} data-field={resolvedFieldName} hidden={fieldHidden}
            onBlur={resolvedFieldName ? handleGroupBlur : undefined}>
        <div className="row g-2 align-items-start">
          <div className={clsx(labelColClassName, "label-wrapper pt-1")}>
            {!floatingLabel && hasLabel ? (<label id={labelId} htmlFor={
                inputId} className={clsx("bs-field-label",
                "bs-field-label-left")}>
                <span className="bs-field-label-text">{label}</span>
                {required ? <span className="bs-field-required" aria-hidden="true">*</span> : null}
              </label>) : null}
          </div>

          <div className={clsx(controlColClassName)}>
            <div className="bs-field-control">{controlBlock}</div>
            {messageRow}
          </div>
        </div>
      </div>);
    }
    // Vertical layout
    return (<div className={rootClass} style={style} data-field={resolvedFieldName} hidden={fieldHidden}
        onBlur={resolvedFieldName ? handleGroupBlur : undefined}>
      <div className="bs-field-control">{controlBlock}</div>
      {messageRow}
    </div>);
}
export default BsFieldWrapper;
