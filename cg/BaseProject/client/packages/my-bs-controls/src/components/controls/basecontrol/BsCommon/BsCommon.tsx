import React from "react";
import { BsFieldLayout,useBsControlDefaults } from "./BsControlConfig";
import type { BsProfileFieldOptions } from "./BsFieldWrapper";
import BsFieldWrapper from "./BsFieldWrapper";
import type { BsFieldBindingProps } from './BsFormBinding';
import type { BsFieldControlType } from '../../shared/BsControlType';
export type BsSize = "xs" | "sm" | "md" | "lg";
export interface BsCommonProps {
    controlType?: BsFieldControlType;
    size?: BsSize;
    fullWidth?: boolean;
    width?: number | string;
    height?: number | string;
    rtlEnabled?: boolean;
    visible?: boolean;
    hint?: string;
    disabled?: boolean;
    invalid?: boolean;
    layout?: BsFieldLayout;
    floatingLabel?: boolean;
    labelColClassName?: string;
    controlColClassName?: string;
}
export interface BsFieldChromeProps extends BsFieldBindingProps {
    /** Opt-in compact field chrome; no extra application-level React component needed. */
    /** Flat identity for data-field, form name and generated message IDs. */
    fieldName?: string;
    /** Optional field-level override of the provider error text preference. */
    showErrorMessages?: boolean;
    /** Called after focus leaves the field + trailing actions (not native input blur). */
    onFieldBlur?: (fieldName: string) => void;
    /** Optional outer geometry overrides; does not change input className. */
    fieldClassName?: string;
    fieldLabelClassName?: string;
    /** Internal: combobox uses its existing outer shell class. */
    comboboxChrome?: boolean;
    /** @deprecated: use fieldName, fieldClassName, onFieldBlur, provider defaults. */
    profileField?: BsProfileFieldOptions;
    id?: string;
    label?: React.ReactNode;
    helpText?: React.ReactNode;
    errorText?: React.ReactNode;
    successText?: React.ReactNode;
    required?: boolean;
    reserveMessageSpace?: boolean;
    className?: string;
    style?: React.CSSProperties;
    children?: React.ReactNode;
}
export function containerStyle(opts: {
    width?: number | string;
    height?: number | string;
    rtlEnabled?: boolean;
    fullWidth?: boolean;
}): React.CSSProperties {
    const { width, height, rtlEnabled, fullWidth } = opts;
    return {
        width: fullWidth ? "100%" : width,
        height,
        direction: rtlEnabled ? "rtl" : undefined
    };
}
/** NOTE: Bootstrap only supports sm/lg. We keep this helper if you still want it elsewhere. */
export function sizePad(size: BsSize): string {
    return `form-control-${size}`;
}
export function sizePadSelect(size: BsSize): string {
    return `form-select-${size}`;
}
export function fieldTone(invalid?: boolean, _disabled?: boolean | undefined): string {
    return invalid ? "is-invalid" : "";
}
export const fieldBase: "form-control" = "form-control";
/** BsFieldChrome wrapper to keep your existing prop model */
export function BsFieldChrome(props: BsFieldChromeProps & {
    layout?: BsFieldLayout;
    floatingLabel?: boolean;
    labelColClassName?: string;
    controlColClassName?: string;
    size?: BsSize;
}) {
    const d = useBsControlDefaults();
    const { id, label, helpText, successText, errorText,
        required, reserveMessageSpace, profileField, fieldName, showErrorMessages,
        onFieldBlur, fieldClassName, fieldLabelClassName, comboboxChrome, className,
        style, children, layout = d.layout, floatingLabel = d.floatingLabel,
        labelColClassName = d.labelColClassName,
        controlColClassName = d.controlColClassName,
        size = d.size, } = props;
    return (<BsFieldWrapper id={id} label={label}
        helpText={helpText} errorText={errorText}
        successText={successText} required={required}
        reserveMessageSpace={reserveMessageSpace} profileField={profileField}
        fieldName={fieldName} showErrorMessages={showErrorMessages}
        onFieldBlur={onFieldBlur} fieldClassName={fieldClassName}
        fieldLabelClassName={fieldLabelClassName} comboboxChrome={comboboxChrome}
        className={className} style={style} layout={
        layout} floatingLabel={floatingLabel} labelColClassName={
        labelColClassName} controlColClassName={
        controlColClassName} size={size}>
      {children}
    </BsFieldWrapper>);
}
export const BsCommon = {
    containerStyle,
    sizePad,
    sizePadSelect,
    fieldTone,
    BsFieldChrome
};
export default BsCommon;
