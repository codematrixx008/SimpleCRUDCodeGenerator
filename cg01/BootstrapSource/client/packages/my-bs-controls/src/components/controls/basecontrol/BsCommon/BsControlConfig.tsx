import { BS_KEYBOARD_DEFAULTS, resolveBsKeyboardOptions, type BsKeyboardOptions } from "./BsKeyboard";
import { BS_DEFAULT_AUTO_COMPLETE, resolveBsAutoComplete, type BsAutoComplete } from './BsAutoComplete';
import React, { createContext, useContext, useMemo } from "react";
import type { BsDropdownControlProps } from '../BsDropdownControl/BsDropdownControl';
import type { BsComboboxControlProps } from '../BsComboboxControl/BsComboboxControl';
import type { BsEntityLookupControlProps } from '../BsEntityLookupControl/types';
/** Application-supplied renderers for schema-bound remote selections. No data-provider imports. */
export interface BsSelectionBindings {
    dropdown: React.ComponentType<BsDropdownControlProps & { controlRef?: React.Ref<HTMLDivElement> }>;
    combobox: React.ComponentType<BsComboboxControlProps>;
    lookup: React.ComponentType<BsEntityLookupControlProps>;
}
export type BsFieldLayout = "vertical" | "horizontal";
export type BsControlDefaults = BsKeyboardOptions & {
    /** Default browser autocomplete hint for value-bearing controls. */
    autoComplete?: BsAutoComplete;
    selectionBindings?: BsSelectionBindings;
    selectionPlaceholder?: string;
    selectionPlaceholderKey?: string;
    inputPlaceholder?: string;
    inputPlaceholderKey?: string;
    size?: "xs" | "sm" | "md" | "lg";
    layout?: BsFieldLayout;
    floatingLabel?: boolean;
    /** Default message space reservation to prevent layout jump */
    reserveMessageSpace?: boolean;
    /** Default horizontal grid cols */
    labelColClassName?: string;
    controlColClassName?: string;
    /** Form field column class per layout */
    verticalColClass?: string;
    horizontalColClass?: string;
    /** Field chrome geometry. Profile keeps legacy data-field and app CSS selectors. */
    fieldChrome?: "standard" | "profile";
    /** Text visibility is independent of invalid borders. */
    showErrorMessages?: boolean;
    /** Optional form-level callback for blur of the entire input + action group. */
    onFieldBlur?: (fieldName: string) => void;
};
export type ResolvedBsControlDefaults = Required<Omit<BsControlDefaults, "onFieldBlur" | "selectionBindings">> &
    Pick<BsControlDefaults, "onFieldBlur" | "selectionBindings">;
const DEFAULTS: ResolvedBsControlDefaults = {
    ...BS_KEYBOARD_DEFAULTS,
    autoComplete: BS_DEFAULT_AUTO_COMPLETE,
    selectionPlaceholder: "Select…",
    selectionPlaceholderKey: "SelectPlaceholder",
    inputPlaceholder: "",
    inputPlaceholderKey: "",
    size: "md",
    layout: "vertical",
    floatingLabel: false,
    reserveMessageSpace: true,
    labelColClassName: "col-sm-4 col-md-4",
    controlColClassName: "col-sm-8 col-md-8",
    verticalColClass: "col-12 col-md-5",
    horizontalColClass: "col-12 col-md-6",
    fieldChrome: "standard",
    showErrorMessages: true
};
const Ctx = createContext<ResolvedBsControlDefaults>(DEFAULTS);
export function BsControlProvider({ defaults, children, }: {
    defaults?: BsControlDefaults;
    children: React.ReactNode;
}) {
    const parentDefaults = useContext(Ctx);
    // Nested scopes only override specified keys, including the app's validation preference.
    // A form can pass an inline defaults object without triggering context updates
    // on every parent render. Only actual preference/handler changes propagate.
    const merged = useMemo(() => ({
        ...parentDefaults,
        ...(defaults ?? {}),
        ...resolveBsKeyboardOptions(defaults, parentDefaults),
        autoComplete: resolveBsAutoComplete(defaults?.autoComplete, undefined, parentDefaults.autoComplete),
        ...(defaults?.selectionPlaceholder !== undefined && defaults.selectionPlaceholderKey === undefined ? { selectionPlaceholderKey: "" } : {}),
        ...(defaults?.inputPlaceholder !== undefined && defaults.inputPlaceholderKey === undefined ? { inputPlaceholderKey: "" } : {})
    }), [parentDefaults, defaults?.enterKeyBehavior, defaults?.tabSelectsHighlightedOption, defaults?.escapeClearsValue, defaults?.deleteClearsSelection, defaults?.openOnFocus, defaults?.autoComplete, defaults?.size, defaults?.layout, defaults?.floatingLabel,
        defaults?.reserveMessageSpace, defaults?.labelColClassName,
        defaults?.controlColClassName, defaults?.verticalColClass,
        defaults?.horizontalColClass, defaults?.fieldChrome,
        defaults?.showErrorMessages, defaults?.onFieldBlur, defaults?.selectionBindings, defaults?.selectionPlaceholder, defaults?.selectionPlaceholderKey, defaults?.inputPlaceholder, defaults?.inputPlaceholderKey]);
    return <Ctx.Provider value={merged}>{children}</Ctx.Provider>;
}
export function useBsControlDefaults() {
    return useContext(Ctx);
}
/**
 * Simple hook to get column class based on current layout
 */
export function useBsColClass(): string {
    const { layout, verticalColClass, horizontalColClass } = useContext(Ctx);
    return layout === "horizontal" ? horizontalColClass : verticalColClass;
}
export const BsControlDefaultsConst = DEFAULTS;
