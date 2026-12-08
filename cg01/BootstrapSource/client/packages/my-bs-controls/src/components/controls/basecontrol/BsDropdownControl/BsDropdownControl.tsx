import { eligibleOption, resolveBsKeyboardOptions, type BsKeyboardOptions } from "../BsCommon/BsKeyboard";
import { BS_INTERNAL_AUTO_COMPLETE, type BsAutoComplete } from '../BsCommon/BsAutoComplete';
import { useSchemaFieldHidden, useSchemaFormField } from '../../../../forms/SchemaFormContext';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import "../BsCommon/BsInputAffixes.css";
import { useBsControlBinding } from "../BsCommon/BsFormBinding";
import React, { forwardRef, useState, useRef, useEffect,
    useCallback, useMemo, useContext, KeyboardEvent, FocusEvent, ReactNode,
    } from "react";
import clsx from "clsx";
import { FloatingFocusManager, FloatingPortal } from '@floating-ui/react';
import {
    BsOptionTable, matchesOption, optionRowId, scrollOptionIntoView, type BsOptionCells, type BsOptionColumn,
} from '../BsOptionTable/BsOptionTable';
import { BsFormContext } from '../../../../forms/BsFormContext';
import { BsCustomOptionContent, type BsCustomOptionPopupContext } from '../BsOptionTable/BsCustomOptionContent';
import { useBsOptionPopup } from '../BsOptionTable/useBsOptionPopup';
import { useBsOpenNotification } from '../BsCommon/useBsOpenNotification';
import { nextComboboxIndex } from '../BsComboboxControl/comboboxUtils';
import "./BsDropdownControl.css";
import { BsCommonProps, BsFieldChromeProps, useBsControlDefaults, BsFieldChrome, containerStyle } from "../BsCommon";
import * as IoIcons from "react-icons/io";
const { IoIosArrowDown } = IoIcons as unknown as {
    [key: string]: React.FC<any>;
};
// ====== TYPES ======
export type DropdownVariant = "outline" | "filled" | "underline";
export type DropdownTone = "primary" | "success" | "warning" | "error";
export type DropdownType = "simple" | "select2" | "addable" | "search" | "autocomplete";
export interface DropdownOption {
    value: string;
    label: string;
    disabled?: boolean;
    icon?: ReactNode;
    description?: string;
    cells?: BsOptionCells;
}
export interface DropdownGroup {
    label: string;
    options: DropdownOption[];
}
// ====== PROPS ======
export type BsDropdownControlProps = BsCommonProps & BsFieldChromeProps & Omit<BsKeyboardOptions, "enterKeyBehavior"> & {
    /** Browser autocomplete hint for the editable value input. */
    autoComplete?: BsAutoComplete;
    options?: DropdownOption[] | DropdownGroup[];
    /** Opt in to table rows instead of renderOption content in the popup. */
    popupColumns?: readonly BsOptionColumn[];
    value?: string | string[];
    defaultValue?: string | string[];
    onChange?: (value: string | string[], option: DropdownOption | DropdownOption[]) => void;
    placeholder?: string;
    variant?: DropdownVariant;
    tone?: DropdownTone;
    type?: DropdownType;
    rounded?: boolean;
    clearable?: boolean;
    multiple?: boolean;
    searchable?: boolean;
    searchableDropdown?: boolean;
    creatable?: boolean;
    maxSelection?: number;
    showCheckboxes?: boolean;
    closeOnSelect?: boolean;
    prefixIcon?: ReactNode;
    suffixIcon?: ReactNode;
    trailingAction?: ReactNode;
    /** Makes dropdown non-interactive but still focusable style-wise */
    readOnly?: boolean;
    valid?: boolean;
    /** Replace only the arrow popup body; the control retains its existing form binding. */
    renderDropdownContent?: (context: BsCustomOptionPopupContext<DropdownOption, string | string[]>) => ReactNode;
    customPopupWidth?: number;
    /** Change when the developer-owned data context changes. */
    popupContextKey?: string;
    /** Hydrated selected values outside the current bounded options list. */
    resolvedOptions?: readonly DropdownOption[];
    renderOption?: (option: DropdownOption, isSelected: boolean) => ReactNode;
    renderValue?: (selected: DropdownOption | DropdownOption[]) => ReactNode;
    noOptionsMessage?: string;
    loading?: boolean;
    loadingMessage?: string;
    onOpenChange?: (open: boolean) => void;
    onFocus?: (e: FocusEvent<HTMLDivElement>) => void;
    onBlur?: (e: FocusEvent<HTMLDivElement>) => void;
    /** External results are already filtered by the caller; local is the default. */
    searchMode?: "local" | "external";
    onSearch?: (query: string) => void;
    onCreateOption?: (value: string) => void;
    /** Optional dirty tracking (same pattern as Input/Date) */
    initialValue?: any;
    onDirtyChange?: (isDirty: boolean) => void;
};
// ====== COMPONENT ======
export const BsDropdownControl = forwardRef<HTMLDivElement, BsDropdownControlProps>(function BsDropdownControl(props, ref) {
    const schema = useSchemaFormField(props.fieldName ?? props.profileField?.name);
    const Adapter = useBsControlDefaults().selectionBindings?.dropdown;
    if (props.fieldName && props.options === undefined && props.binding !== 'manual' && props.validationRegistration !== 'presentation' && (schema?.SourceKey || schema?.ChoiceGroupId)) {
        if (!Adapter) throw new Error(`Missing selection binding for ${props.fieldName}`);
        return <Adapter {...props} controlRef={ref}/>;
    }
    return <BsDropdownControlView {...props} ref={ref}/>;
});
const BsDropdownControlView = forwardRef<HTMLDivElement, BsDropdownControlProps>(function BsDropdownControlView(props, ref) {
  const uiText = useBsMessages();
    props = useBsControlBinding(props, "dropdown");
    const d = useBsControlDefaults();
    const {
    // defaults from context
    size = d.size, layout = d.layout, floatingLabel = d.floatingLabel,
        labelColClassName = d.labelColClassName,
        controlColClassName = d.controlColClassName,
        reserveMessageSpace = d.reserveMessageSpace,
    // BsCommonProps
    disabled = false, invalid, fullWidth, hint, rtlEnabled, visible = true, width, height,
    // Field chrome props
    className: _className, id, label, helpText, errorText, successText, required, style,
    profileField, fieldName, fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur,
    // Dropdown props
    autoComplete, options = [], value, defaultValue, onChange, popupColumns,
        placeholder = "Select an option", variant = "outline",
        tone = "primary", type = "simple", rounded = false,
        clearable = true, multiple = false, searchable = false,
        searchableDropdown = false, // new
    creatable = false, maxSelection, showCheckboxes = false,
        closeOnSelect = true, prefixIcon, suffixIcon, trailingAction,
        valid = false, renderOption, renderValue,
        noOptionsMessage = "No options available",
        loading = false, loadingMessage = "Loading...",
        onFocus, onBlur, onSearch, onCreateOption,
    // Dirty tracking
    initialValue, onDirtyChange, } = props;
    const fieldHidden = useSchemaFieldHidden(fieldName ?? profileField?.name);
    const customContent = props.renderDropdownContent;
    const form = useContext(BsFormContext);
    const customScope = JSON.stringify([form?.instance, fieldName, props.popupContextKey]);
    const [customSelection, setCustomSelection] = useState<{ scope: string; items: DropdownOption[] }>({ scope: '', items: [] });
    const [isOpen, setIsOpen] = useState(false);
    const customOpen = useRef(false);
    const effectiveOpen = isOpen && visible && !fieldHidden && !disabled && !props.readOnly;
    useBsOpenNotification(effectiveOpen, props.onOpenChange);
    const [searchQuery, setSearchQuery] = useState("");
    useEffect(() => { if (!effectiveOpen && (props.resolvedOptions || props.searchMode === "external")) setSearchQuery(""); }, [effectiveOpen, Boolean(props.resolvedOptions), props.searchMode]);
    const [internalValue, setInternalValue] = useState<string | string[]>(defaultValue ?? initialValue ?? (multiple || type === "select2" ? [] : ""));
    const [newOptionValue, setNewOptionValue] = useState("");
    const [focusedValue, setFocusedValue] = useState<string>();
    const [explicitHighlight, setExplicitHighlight] = useState(false);
    const keyboard = resolveBsKeyboardOptions(props, d);
    const columns = popupColumns?.length ? popupColumns : undefined;
    const tableMode = Boolean(columns || customContent);
    const tableOpen = Boolean(tableMode && isOpen && visible && !fieldHidden && !disabled && !props.readOnly);
    const close = useCallback(() => {
        customOpen.current = false;
        setIsOpen(false);
        setFocusedValue(undefined);
        setExplicitHighlight(false);
        setSearchQuery("");
    }, []);
    const { refs, context, floatingStyles, getFloatingProps } = useBsOptionPopup(effectiveOpen, close, customContent ? props.customPopupWidth ?? 560 : undefined, { matchAnchorWidth: !tableMode });
    const containerRef = useRef<HTMLDivElement | null>(null);
    const triggerRef = useRef<HTMLDivElement | null>(null);
    const setContainer = useCallback((node: HTMLDivElement | null) => {
        containerRef.current = node;
        refs.setReference(node);
    }, [refs.setReference]);
    const setTrigger = useCallback((node: HTMLDivElement | null) => {
        triggerRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
    }, [ref]);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const inlineSearchRef = useRef<HTMLInputElement>(null);
    const isMultiple = multiple || type === "select2";
    const isControlled = typeof value !== "undefined";
    const currentValue = isControlled ? value : internalValue;
    const hasError = Boolean(invalid || errorText);
    const hasSuccess = Boolean(!hasError && (valid || successText));
    // Central flag for search behavior
    const isSearchable = searchable || searchableDropdown || type === "autocomplete" || type === "search";
    const customItems = useMemo(() => customContent && customSelection.scope === customScope ? customSelection.items : [], [Boolean(customContent), customSelection, customScope]);
    const customSession = JSON.stringify([customScope, currentValue]);
    const liveSession = useRef(customSession);
    liveSession.current = customSession;
    customOpen.current = effectiveOpen;
    useEffect(() => { close(); setSearchQuery(""); }, [customScope, Boolean(customContent), close]);
    // ---- flatten options
    const flattenedOptions = useCallback((): DropdownOption[] => {
        const isGrouped = Array.isArray(options) && options.length > 0 && "options" in (options[0] as any);
        const rows = isGrouped ? (options as DropdownGroup[]).flatMap(g => g.options) : options as DropdownOption[];
        if (!customItems.length && !props.resolvedOptions?.length) return rows;
        const merged = [...customItems, ...rows, ...(props.resolvedOptions ?? [])];
        return merged.filter((row, index) => merged.findIndex(item => item.value === row.value) === index);
    }, [
        options, customItems, props.resolvedOptions
    ]);
    const getSelectedOptions = useCallback((): DropdownOption | DropdownOption[] => {
        const all = flattenedOptions();
        if (isMultiple) {
            const vals = Array.isArray(currentValue) ? currentValue : [];
            return all.filter((o) => vals.includes(o.value));
        }
        return all.find((o) => o.value === currentValue) || {
            value: "", label: ""
        };
    }, [
        currentValue, isMultiple, flattenedOptions
    ]);
    const getFilteredOptions = useCallback((): DropdownOption[] | DropdownGroup[] => {
        if (props.searchMode === "external" || !searchQuery.trim())
            return options;
        const q = searchQuery.toLowerCase();
        const matches = (option: DropdownOption) => columns
            ? matchesOption(option, searchQuery.trim().toLocaleLowerCase(), columns) : option.label.toLowerCase().includes(q);
        const isGrouped = Array.isArray(options) && options.length > 0 && "options" in (options[0] as any);
        if (isGrouped) {
            return (options as DropdownGroup[])
                .map((g) => ({
                ...g,
                options: g.options.filter(matches)
            }))
                .filter((g) => g.options.length > 0);
        }
        return (options as DropdownOption[]).filter(matches);
    }, [
        options, searchQuery, columns, props.searchMode,
    ]);
    const tableGroups = useMemo(() => {
        if (!columns || loading) return [];
        const filtered = getFilteredOptions();
        return (filtered.length && "options" in filtered[0])
            ? (filtered as DropdownGroup[]).map(group => ({ label: group.label, rows: group.options }))
            : [{ rows: filtered as DropdownOption[] }];
    }, [columns, loading, getFilteredOptions]);
    const tableRows = useMemo(() => tableGroups.flatMap(group => group.rows), [tableGroups]);
    const keyboardRows = useMemo(() => {
        if (loading) return [];
        if (columns) return tableRows;
        const filtered = getFilteredOptions();
        return filtered.length && "options" in filtered[0]
            ? (filtered as DropdownGroup[]).flatMap(group => group.options) : filtered as DropdownOption[];
    }, [loading, columns, tableRows, getFilteredOptions]);
    const focusedIndex = keyboardRows.findIndex(row => row.value === focusedValue && !row.disabled);
    const setFocusedIndex = (next: number | ((previous: number) => number)) => {
        const index = typeof next === "function" ? next(focusedIndex) : next;
        setFocusedValue(keyboardRows[index]?.value);
    };
    const focusTrigger = () => (inlineSearchRef.current ?? triggerRef.current)?.focus();
    const openPopup = (direction: 1 | -1 = 1) => {
        setIsOpen(true);
        setExplicitHighlight(false);
        const selected = keyboardRows.findIndex(row => !row.disabled && row.value === currentValue);
        setFocusedIndex(selected >= 0 ? selected : nextComboboxIndex(keyboardRows, -1, direction));
    };
    const updateDirty = (nextValue: any) => {
        if (!onDirtyChange)
            return;
        const a = JSON.stringify(nextValue ?? (isMultiple ? [] : ""));
        const b = JSON.stringify(initialValue ?? defaultValue ?? (isMultiple ? [] : ""));
        onDirtyChange(a !== b);
    };
    const dropdownId = id!;
    const optionsId = `${dropdownId}-listbox`;
    function closeWhenFocusLeaves(event: FocusEvent<HTMLDivElement>) {
        const next = event.relatedTarget;
        if (effectiveOpen && next && !containerRef.current?.contains(next) && !refs.floating.current?.contains(next)) close();
    }
    const activeRow = effectiveOpen && focusedIndex >= 0
        ? columns ? optionRowId(optionsId, focusedIndex) : `${dropdownId}-option-${focusedIndex}` : undefined;
    useEffect(() => {
        if (activeRow) scrollOptionIntoView(activeRow);
    }, [activeRow]);
    useEffect(() => {
        if (disabled || props.readOnly || !visible || fieldHidden) close();
    }, [disabled, props.readOnly, visible, fieldHidden, close]);
    // ---- select option
    const handleSelectOption = (option: DropdownOption, restoreFocus = true) => {
        if (disabled || props.readOnly || option.disabled || loading || !visible || fieldHidden || !(form?.isCurrent() ?? true))
            return;
        let newValue: string | string[];
        if (isMultiple) {
            const cur = Array.isArray(currentValue) ? currentValue : [];
            const selected = cur.includes(option.value);
            const next = selected ? cur.filter((v) => v !== option.value) : [
                ...cur, option.value
            ];
            newValue = next.slice(0, maxSelection || Infinity);
        }
        else {
            newValue = option.value;
            if (closeOnSelect) {
                if (restoreFocus) focusTrigger();
                setIsOpen(false);
            }
        }
        if (!isControlled)
            setInternalValue(newValue);
        const all = flattenedOptions();
        const candidates = customContent && !all.some(row => row.value === option.value) ? [...all, option] : all;
        const selectedOptions = isMultiple
            ? candidates.filter(o => (newValue as string[]).includes(o.value))
            : option;
        if (customContent) {
            setCustomSelection({ scope: customScope, items: Array.isArray(selectedOptions) ? selectedOptions : [selectedOptions] });
        }
        onChange?.(newValue, selectedOptions as any);
        updateDirty(newValue);
        setSearchQuery("");
        if (props.resolvedOptions || props.searchMode === "external") onSearch?.("");
        setFocusedIndex(-1);
    };
    const handleClear = () => {
        if (disabled || props.readOnly || !clearable || !visible || fieldHidden || !(form?.isCurrent() ?? true))
            return;
        const newValue = isMultiple ? [] : "";
        if (!isControlled)
            setInternalValue(newValue);
        if (customContent) setCustomSelection({ scope: customScope, items: [] });
        onChange?.(newValue, isMultiple ? [] : {
            value: "", label: ""
        });
        updateDirty(newValue);
        setSearchQuery("");
        setFocusedIndex(-1);
    };
    const handleCreate = () => {
        if (disabled || props.readOnly || !newOptionValue.trim())
            return;
        onCreateOption?.(newOptionValue);
        const opt: DropdownOption = {
            value: newOptionValue.toLowerCase().replace(/\s+/g, "-"),
            label: newOptionValue
        };
        handleSelectOption(opt);
        setNewOptionValue("");
    };
    // The popup owns selection keys; editable text retains native editing.
    const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        if (disabled || props.readOnly || fieldHidden || !visible || e.defaultPrevented || e.nativeEvent.isComposing) return;
        const target = e.target as HTMLElement;
        if (target.closest('button, .bs-dropdown-add-input, .bs-combobox-trailing')) return;
        const fromInput = target.matches('input,textarea,[contenteditable=true]');
        if (e.key === 'Delete' && e.altKey && canClear && containerRef.current?.contains(target) && !refs.floating.current?.contains(target)) {
            e.preventDefault(); handleClear(); if (target === searchInputRef.current) focusTrigger(); close(); return;
        }
        if (customContent) {
            if (!containerRef.current?.contains(target) || refs.floating.current?.contains(target)) return;
            if (e.key === 'Escape' && effectiveOpen) { e.preventDefault(); e.stopPropagation(); close(); return; }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ' && !fromInput) {
                e.preventDefault(); openPopup();
            }
            return;
        }
        const candidate = eligibleOption(keyboardRows, focusedValue, loading);
        if (e.key === 'Tab') {
            // Interactive add-option content retains its own focus traversal.
            if (type === 'addable') return;
            if (effectiveOpen && !isMultiple && keyboard.tabSelectsHighlightedOption && candidate && (!isSearchable || explicitHighlight)) handleSelectOption(candidate, false);
            if (target === searchInputRef.current) focusTrigger();
            close();
            return; // never prevent native Tab/Shift+Tab or restore trigger focus
        }
        if (e.key === 'Escape') {
            if (effectiveOpen) { e.preventDefault(); e.stopPropagation(); if (target === searchInputRef.current) focusTrigger(); close(); }
            else if (keyboard.escapeClearsValue && canClear) { e.preventDefault(); e.stopPropagation(); handleClear(); }
            return;
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && canClear && !fromInput && !isSearchable && !isMultiple && keyboard.deleteClearsSelection) {
            e.preventDefault(); handleClear(); close(); return;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (e.altKey && e.key === 'ArrowUp') { if (target === searchInputRef.current) focusTrigger(); close(); return; }
            if (!effectiveOpen) { openPopup(e.key === 'ArrowDown' ? 1 : -1); setExplicitHighlight(true); }
            else if (!e.altKey) { setExplicitHighlight(true); setFocusedIndex(nextComboboxIndex(keyboardRows, focusedIndex, e.key === 'ArrowDown' ? 1 : -1)); }
            return;
        }
        if (!fromInput && effectiveOpen && (e.key === 'Home' || e.key === 'End')) {
            e.preventDefault(); setFocusedIndex(nextComboboxIndex(keyboardRows, -1, e.key === 'Home' ? 1 : -1)); return;
        }
        if (e.key === 'Enter' || e.key === ' ' && !fromInput) {
            e.preventDefault();
            if (!effectiveOpen) openPopup();
            else if (candidate) { handleSelectOption(candidate); if (!isMultiple && closeOnSelect) focusTrigger(); }
            else if (creatable && !loading && newOptionValue.trim()) handleCreate();
            return;
        }
        // Type-to-search from a select trigger; do not consume ordinary text editing.
        if (isSearchable && !fromInput && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
            e.preventDefault(); setIsOpen(true);
            const next = searchQuery + e.key;
            setSearchQuery(next); setFocusedValue(undefined); setExplicitHighlight(false); onSearch?.(next);
        }
    };
    // useEffect(() => {
    //   if (isOpen && searchable && searchInputRef.current) searchInputRef.current.focus();
    // }, [isOpen, searchable]);
    useEffect(() => {
        if (customContent || !isOpen || !isSearchable)
            return;
        if (searchableDropdown && inlineSearchRef.current) {
            inlineSearchRef.current.focus();
        }
        else if (searchInputRef.current) {
            searchInputRef.current.focus();
        }
    }, [
        isOpen, isSearchable, searchableDropdown, customContent
    ]);
    // ---- computed
    const canClear = Boolean(clearable && !disabled && !props.readOnly && (isMultiple ? (currentValue as string[])?.length : currentValue));
    const selected = getSelectedOptions();
    const selectedLabel = !isMultiple ? (selected as DropdownOption)?.label : undefined;
    const renderSelectedValue = () => {
        if (renderValue)
            return renderValue(selected);
        if (isMultiple) {
            const arr = selected as DropdownOption[];
            if (!arr.length)
                return <span className="bs-dropdown-placeholder">{placeholder}</span>;
            if (type === "select2") {
                return (<div className="bs-dropdown-multiple-values">
              {arr.slice(0, 3).map((opt) => (<span key={opt.value} className="bs-dropdown-tag">
                  {opt.label}
                  <button type="button" className="bs-dropdown-tag-remove" onClick={(e) => {
                            e.stopPropagation();
                            handleSelectOption(opt);
                        }} tabIndex={-1}>
                    ×
                  </button>
                </span>))}
              {arr.length > 3 && <span className="bs-dropdown-more">+{arr.length - 3} more</span>}
            </div>);
            }
            return <span>{arr.length} selected</span>;
        }
        const single = selected as DropdownOption;
        return single.value ? <span>{single.label}
            </span> : <span className="bs-dropdown-placeholder">{
            placeholder}</span>;
    };
    const renderOptionItem = (option: DropdownOption, index: number) => {
        const selectedFlag = isMultiple
            ? (Array.isArray(currentValue) ? currentValue : []).includes(option.value)
            : currentValue === option.value;
        const focused = index === focusedIndex;
        const content = renderOption ? (renderOption(option, selectedFlag)) : (<>
          {showCheckboxes && isMultiple && (<input type="checkbox" readOnly checked={
              selectedFlag} tabIndex={-1} aria-hidden="true" className="bs-dropdown-checkbox-input"/>)}
          {option.icon && <span className="bs-dropdown-option-icon">{option.icon}</span>}
          <div className="bs-dropdown-option-content">
            <div className="bs-dropdown-option-label">{option.label}</div>
            {option.description && <div className="bs-dropdown-option-description">{option.description}</div>}
          </div>
          {!isMultiple && selectedFlag && <span className="bs-dropdown-option-checkmark">✓</span>}
        </>);
        return (<div key={option.value} id={`${dropdownId}-option-${index}`} role="option" aria-selected={selectedFlag} aria-disabled={option.disabled || undefined} className={
            clsx("bs-dropdown-option", selectedFlag && "bs-dropdown-option-selected",
            focused && "bs-dropdown-option-focused",
            option.disabled && "bs-dropdown-option-disabled")}
            onMouseEnter={() => { if (!option.disabled) { setExplicitHighlight(true); setFocusedIndex(index); } }}
            onMouseDown={event => event.preventDefault()}
            onClick={() => handleSelectOption(option)}
            >
          {content}
        </div>);
    };
    const renderOptions = () => {
        const filtered = getFilteredOptions();
        if (loading)
            return <div className="bs-dropdown-loading">{loadingMessage}</div>;
        if (!filtered.length)
            return <div className="bs-dropdown-no-options">{noOptionsMessage}</div>;
        const isGrouped = Array.isArray(filtered) && filtered.length > 0 && "options" in (filtered[0] as any);
        if (isGrouped) {
            let runningIndex = 0;
            return (filtered as DropdownGroup[]).map((group) => (<div key={group.label} className="bs-dropdown-group">
            <div className="bs-dropdown-group-label">{group.label}</div>
            {group.options.map((opt) => renderOptionItem(opt, runningIndex++))}
          </div>));
        }
        return (filtered as DropdownOption[]).map((opt, i) => renderOptionItem(opt, i));
    };
    const menu = customContent ? <BsCustomOptionContent key={customSession}
        render={customContent} currentValue={currentValue ?? (isMultiple ? [] : '')} searchText={searchQuery}
        isSelectable={item => Boolean(item && !item.disabled && typeof item.value === 'string' && item.value && typeof item.label === 'string')}
        isCurrent={() => customOpen.current && liveSession.current === customSession && (form?.isCurrent() ?? true)}
        onSelect={item => {
            handleSelectOption(item);
            close();
            customOpen.current = false;
            focusTrigger();
        }} onClose={() => { close(); customOpen.current = false; focusTrigger(); }}/>
        : <>
        {isSearchable && !searchableDropdown &&
          <div className="bs-dropdown-search">
            <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} ref={searchInputRef} value={searchQuery}
              onChange={event => {
                setSearchQuery(event.target.value);
                setFocusedIndex(-1);
                setExplicitHighlight(false);
                onSearch?.(event.target.value);
              }}
              aria-label={`Search ${typeof label === 'string' ? label : 'options'}`}
              role="combobox" aria-expanded={effectiveOpen}
              aria-haspopup={columns ? 'grid' : 'listbox'} aria-controls={optionsId}
              aria-activedescendant={activeRow}
              placeholder="Search..." className="bs-dropdown-search-input" />
          </div>}
        {type === 'addable' && (
          <div className="bs-dropdown-add-option">
            <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={newOptionValue} onChange={event => setNewOptionValue(event.target.value)}
              placeholder="Add new option..." className="bs-dropdown-add-input"
              onKeyDown={event => {
                if (event.nativeEvent.isComposing || event.key !== 'Enter') return;
                event.preventDefault();
                event.stopPropagation();
                handleCreate();
              }} />
            <button type="button" className="bs-dropdown-add-btn" disabled={!newOptionValue.trim()}
              onClick={handleCreate}>{uiText("Add", "Add")}</button>
          </div>
        )}
        {columns ?
          <>
            <BsOptionTable id={optionsId} label={typeof label === 'string' ? label : 'Options'}
              columns={columns} groups={tableGroups} activeIndex={focusedIndex} multiple={isMultiple}
              isSelected={option => isMultiple
                ? Array.isArray(currentValue) && currentValue.includes(option.value) : currentValue === option.value}
              onHighlight={index => { setExplicitHighlight(true); setFocusedIndex(index); }} onSelect={handleSelectOption} />
            {!tableRows.length && <div className="bs-dropdown-loading" role="status">
              {loading ? loadingMessage : noOptionsMessage}
            </div>}
          </> : <div className="bs-dropdown-options">{renderOptions()}</div>}
      </>;
    if (visible === false || fieldHidden)
        return null;
        return (<BsFieldChrome id={dropdownId} profileField={profileField} fieldName={fieldName}
        fieldClassName={fieldClassName} fieldLabelClassName={fieldLabelClassName}
        showErrorMessages={showErrorMessages} onFieldBlur={onFieldBlur} label={
        label} helpText={helpText} errorText={
        errorText} successText={successText} required={
        required} reserveMessageSpace={reserveMessageSpace}
        className={clsx("bs-field", fullWidth && "w-100")}
        style={{
        ...containerStyle({
            width, height, rtlEnabled, fullWidth
        }), ...style
    }} layout={layout} floatingLabel={floatingLabel}
        labelColClassName={labelColClassName} controlColClassName={
        controlColClassName} size={size}>
        <div ref={setContainer} id={`${dropdownId}-root`}
            className={clsx("bs-dropdown", `bs-dropdown-${size}`,
            `bs-dropdown-${variant}`, `bs-dropdown-${type}`,
            `bs-dropdown-tone-${tone}`, fullWidth && "bs-dropdown-full-width",
            disabled && "bs-dropdown-disabled",
            props.readOnly && "bs-dropdown-readonly",
            hasError && "bs-dropdown-error", hasSuccess && "bs-dropdown-success",
            isOpen && "bs-dropdown-open", rounded && "bs-dropdown-rounded")}
            style={{
        width: fullWidth ? "100%" : undefined
    }} onKeyDown={handleKeyDown} onBlur={!customContent ? closeWhenFocusLeaves : undefined} title={hint}>
          {/* Trigger */}
          <div id={searchableDropdown ? `${dropdownId}-trigger` : dropdownId} role={searchableDropdown ? undefined : customContent ? "button" : "combobox"} {...{'aria-label':props['aria-label'] ?? (typeof label === 'string' ? label : undefined),'aria-labelledby':props['aria-labelledby'],'aria-describedby':props['aria-describedby'],'aria-errormessage':props['aria-errormessage']}} aria-haspopup={customContent ? "dialog" : columns ? "grid" : "listbox"} aria-expanded={tableMode ? tableOpen : isOpen}
            aria-controls={isOpen ? optionsId : undefined}
            aria-activedescendant={!searchableDropdown && !isSearchable && !customContent ? activeRow : undefined}
            aria-keyshortcuts={!searchableDropdown && canClear ? "Alt+Delete" : undefined}
            aria-disabled={(disabled || props.readOnly) || undefined}
            ref={setTrigger} className={
              clsx("bs-dropdown-trigger", prefixIcon && "bs-dropdown-has-prefix",
              (suffixIcon || canClear) && "bs-dropdown-has-suffix")}
              tabIndex={disabled || props.readOnly || searchableDropdown ? -1 : 0}
              onClick={() => {
                if (disabled || props.readOnly) return;
                // Searchable focus may already have opened this popup; click is idempotent.
                if (isSearchable && !customContent) { if (!effectiveOpen) openPopup(); }
                else if (effectiveOpen) close();
                else openPopup();
            }}
    onFocus={(e) => {
            onFocus?.(e);
            if (keyboard.openOnFocus && !customContent && !disabled && !props.readOnly && isSearchable &&
                !((e.target as HTMLElement).closest("button")) &&
                !e.currentTarget.contains(e.relatedTarget as Node | null)) openPopup();
        }} onBlur={onBlur} aria-invalid={hasError || undefined}>
            {prefixIcon && <span className="bs-dropdown-prefix-icon">{prefixIcon}</span>}

            <div className="bs-dropdown-value">
              {searchableDropdown ? (<input autoComplete={autoComplete} ref={
                  inlineSearchRef} id={dropdownId} className={clsx("bs-dropdown-search-inline", selectedLabel && "bs-dropdown-search-selected")}
                  disabled={disabled} readOnly={props.readOnly} tabIndex={props.readOnly ? -1 : undefined}
                  role="combobox"
                  aria-label={props['aria-label'] ?? (typeof label === 'string' ? label : 'Search options')}
                  aria-labelledby={props['aria-labelledby']} aria-describedby={props['aria-describedby']}
                  aria-expanded={effectiveOpen} aria-haspopup={customContent ? 'dialog' : columns ? 'grid' : 'listbox'}
                  aria-controls={effectiveOpen ? optionsId : undefined} aria-activedescendant={!customContent ? activeRow : undefined}
                  aria-autocomplete="list" aria-keyshortcuts={canClear ? "Alt+Delete" : undefined}
                  value={
                  isOpen ? searchQuery : ""} onClick={
                  (e) => { e.stopPropagation(); if (!disabled && !props.readOnly && !customContent && !effectiveOpen) openPopup(); }} onChange={
                  (e) => {
                setSearchQuery(e.target.value);
                setFocusedIndex(-1);
                setExplicitHighlight(false);
                if (!customContent) onSearch?.(e.target.value);
                if (!isOpen)
                    setIsOpen(true);
            }} placeholder={selectedLabel || placeholder}/>) : (renderSelectedValue())}
            </div>

            {canClear ? (<button type="button" className="bs-dropdown-clear-btn bs-clear-on-focus" tabIndex={-1} onMouseDown={e => { e.preventDefault(); e.stopPropagation(); }} aria-label={`Clear ${typeof label === 'string' ? label : 'selection'}`} onClick={(e) => {
                e.stopPropagation();
                (inlineSearchRef.current ?? triggerRef.current)?.focus();
                handleClear();
                close();
            }}>
                ✕
              </button>) : null}

            {suffixIcon && <span className="bs-dropdown-suffix-icon">{suffixIcon}</span>}
            {/* Replace arrow span with a button to reliably toggle the list */}
            <button type="button" className="bs-dropdown-arrow-btn" tabIndex={-1} aria-label="Toggle dropdown" aria-expanded={tableMode ? tableOpen : isOpen}
            aria-haspopup={customContent ? "dialog" : columns ? "grid" : undefined} disabled={Boolean(disabled || props.readOnly)} onMouseDown={e => {
            // Preserve focus for pointer activation; click is the sole toggle owner.
            e.preventDefault();
            e.stopPropagation();
        }} onClick={e => {
            e.stopPropagation();
            if (disabled || props.readOnly) return;
            if (effectiveOpen) close();
            else {
                focusTrigger();
                openPopup();
            }
        }}>
              <IoIosArrowDown fontSize="1rem"/>
            </button>
            {trailingAction && <span className="bs-combobox-trailing"
              onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>{trailingAction}</span>}
          </div>

          {tableOpen && <FloatingPortal>
            <FloatingFocusManager context={context} modal={false} initialFocus={customContent && !searchableDropdown ? 0 : -1}
              returnFocus={Boolean(customContent)} closeOnFocusOut={Boolean(customContent)}>
              <div {...getFloatingProps()} ref={refs.setFloating} style={floatingStyles} className="bs-option-table-popup"
                id={customContent ? optionsId : undefined} role={customContent ? 'dialog' : undefined}
                aria-label={customContent ? (typeof label === 'string' ? label : 'Options') : undefined}>
                {menu}
              </div>
            </FloatingFocusManager>
          </FloatingPortal>}
          {!tableMode && effectiveOpen && <FloatingPortal>
            <FloatingFocusManager context={context} modal={false} initialFocus={-1} returnFocus={false} closeOnFocusOut={false}>
              <div {...getFloatingProps()} ref={refs.setFloating} style={floatingStyles}
                id={optionsId} role="listbox" aria-multiselectable={isMultiple || undefined}
                className="bs-dropdown-menu bs-dropdown-menu--anchored">{menu}</div>
            </FloatingFocusManager>
          </FloatingPortal>}
        </div>
      </BsFieldChrome>);
});
BsDropdownControl.displayName = "BsDropdownControl";
export default BsDropdownControl;
