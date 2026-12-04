import { eligibleOption, resolveBsKeyboardOptions, type BsKeyboardOptions } from "../BsCommon/BsKeyboard";
import { type BsAutoComplete } from '../BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import "../BsCommon/BsInputAffixes.css";
import { useBsControlBinding } from "../BsCommon/BsFormBinding";
import { useSchemaFieldHidden, useSchemaFormField } from "../../../../forms/SchemaFormContext";
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { FloatingFocusManager, FloatingPortal } from '@floating-ui/react';
import { BsFormContext } from '../../../../forms/BsFormContext';
import { BsCustomOptionContent, type BsCustomOptionPopupContext } from '../BsOptionTable/BsCustomOptionContent';
import { useBsOptionPopup } from '../BsOptionTable/useBsOptionPopup';
import { BsFieldChrome } from '../BsCommon/BsCommon';
import { useBsControlDefaults } from '../BsCommon/BsControlConfig';
import type { BsCommonProps, BsFieldChromeProps } from '../BsCommon/BsCommon';
import './BsComboboxControl.css';
import {
  BsOptionTable, matchesOption, optionRowId, scrollOptionIntoView, type BsOptionCells, type BsOptionColumn,
} from '../BsOptionTable/BsOptionTable';
import { useBsOpenNotification } from '../BsCommon/useBsOpenNotification';
import { filterComboboxOptions, nextComboboxIndex, exactComboboxOption } from './comboboxUtils';

export interface BsComboboxOption {
  value: string;
  label: string;
  disabled?: boolean;
  cells?: BsOptionCells;
}

/**
 * Single-selection, controlled editable combobox. Selection and Clear commit a value.
 * Creatable lists also accept an explicit Add new selection.
 *
 * The optional trailing action is INSIDE the same border as the input and dropdown arrow.
 * It is deliberately lookup-agnostic; BsEntityLookupControl supplies its own search action.
 */
export interface BsComboboxControlProps extends BsCommonProps, BsFieldChromeProps, Omit<BsKeyboardOptions, "enterKeyBehavior"> {
  /** Hide the complete control without changing its bound value. */
  /** Browser autocomplete hint for the editable value input. */
  autoComplete?: BsAutoComplete;
  hidden?: boolean;
  options?: BsComboboxOption[];
  /** Opt in to a multi-column popup. Selection still commits the option value. */
  popupColumns?: readonly BsOptionColumn[];
  /** Optional developer-owned content in place of the ordinary arrow popup. */
  renderDropdownContent?: (context: BsCustomOptionPopupContext<BsComboboxOption, string>) => ReactNode;
  customPopupWidth?: number;
  popupContextKey?: string;
  /** Offer nonblank typed text as a new option. Its value is the entered label. */
  creatable?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  clearable?: boolean;
  loading?: boolean;
  noOptionsMessage?: string;
  /** Notify the application when the existing suggestion list opens/closes. */
  onOpenChange?: (open: boolean) => void;
  /** The caller supplies matching options and receives null when the search closes. */
  suggestionSearch?: {
    onTextChange: (text: string | null) => void;
    error?: string;
    onRetry?: () => void;
  };
  readOnly?: boolean;
  trailingAction?: ReactNode;
  /** Text shown before options hydrate, for name-valued selections. */
  fallbackLabel?: string;
  /** Accessible name for compact fields with external display-only labels. */
  'aria-label'?: string;
}

export function BsComboboxControl(props: BsComboboxControlProps) {
  const schema = useSchemaFormField(props.fieldName ?? props.profileField?.name);
  const Adapter = useBsControlDefaults().selectionBindings?.combobox;
  if (props.fieldName && props.options === undefined && !props.suggestionSearch && props.binding !== 'manual' && props.validationRegistration !== 'presentation' && (schema?.SourceKey || schema?.ChoiceGroupId)) {
    if (!Adapter) throw new Error(`Missing selection binding for ${props.fieldName}`);
    return <Adapter {...props}/>;
  }
  return <BsComboboxControlView {...props}/>;
}
function BsComboboxControlView(props: BsComboboxControlProps) {
  const uiText = useBsMessages();
  const boundProps = useBsControlBinding(props, "combobox");
  const {
  autoComplete, id, label, value = '', onChange = () => {}, options = [], placeholder = 'Select...',
  clearable = true, loading = false, noOptionsMessage = 'No matching records', creatable = false, suggestionSearch,
  disabled = false, readOnly = false, invalid, required, errorText, helpText,
  className, style, hidden: hiddenProp = false, visible = true, layout, size, trailingAction, fallbackLabel, profileField,
  fieldName, fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, 'aria-errormessage': errorMessage, popupColumns,
} = boundProps;
  const hidden = hiddenProp || !visible;
  const fieldHidden = useSchemaFieldHidden(fieldName ?? profileField?.name);
  const defaults = useBsControlDefaults();
  const keyboard = resolveBsKeyboardOptions(boundProps, defaults);
  const resolvedSize = size ?? defaults.size;
  const inputId = id!;
  const columns = popupColumns?.length ? popupColumns : undefined;
  const listId = `${inputId}-listbox`;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const customOpen = useRef(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [activeValue, setActiveValue] = useState<string>();
  const [explicitHighlight, setExplicitHighlight] = useState(false);
  const customContent = props.renderDropdownContent;
  const form = useContext(BsFormContext);
  const customScope = JSON.stringify([form?.instance, fieldName, props.popupContextKey]);
  const [customSelection, setCustomSelection] = useState<{ scope: string; item: BsComboboxOption }>();
  const customSession = JSON.stringify([customScope, value]);
  const liveSession = useRef(customSession);
  liveSession.current = customSession;
  const locked = disabled || readOnly;
  const popupOpen = open && !locked && !fieldHidden && !hidden;
  useBsOpenNotification(popupOpen, props.onOpenChange);
  const { onTextChange: onSearchTextChange, error: searchError, onRetry: retrySearch } = suggestionSearch ?? {};
  const searchCallback = useRef(onSearchTextChange);
  searchCallback.current = onSearchTextChange;
  const searchActive = useRef(false);
  const notifySearch = (text: string) => {
    searchActive.current = true;
    searchCallback.current?.(text);
  };

  const selected = useMemo(() => options.find(option => option.value === value), [options, value]);
  const selectedText = (customContent && customSelection?.scope === customScope && customSelection.item.value === value ? customSelection.item.label : undefined) ?? selected?.label ?? (value !== '' ? fallbackLabel ?? '' : '');
  const inputValue = editing ? draft : selectedText;
  const filtered = useMemo(() => {
    if (onSearchTextChange) return options;
    const matches = filterComboboxOptions(options, draft, showAll || !editing, (option, term) => matchesOption(option, term, columns));
    const newLabel = creatable && editing ? draft.trim() : '';
    if (!newLabel || options.some(option =>
      option.value === newLabel || option.label.trim().toLocaleLowerCase() === newLabel.toLocaleLowerCase())) return matches;
    return [...matches, { value: newLabel, label: uiText('AddOption', 'Add “{{label}}”', { label: newLabel }) }];
  }, [options, draft, editing, showAll, columns, creatable, uiText, onSearchTextChange]);
  const activeIndex = filtered.findIndex(option => option.value === activeValue && !option.disabled);
  const setActiveIndex = (index: number) => setActiveValue(filtered[index]?.value);
  const firstEnabledIndex = (list: BsComboboxOption[]) => list.findIndex(option => !option.disabled);

  const close = useCallback(() => {
    customOpen.current = false;
    setOpen(false);
    setEditing(false);
    setShowAll(false);
    setDraft('');
    setActiveValue(undefined);
    setExplicitHighlight(false);
    if (searchActive.current) {
      searchActive.current = false;
      if (!customContent) searchCallback.current?.(null);
    }
  }, [Boolean(customContent)]);

  const customPopup = useBsOptionPopup(popupOpen, close, customContent ? props.customPopupWidth ?? 560 : undefined, {
    matchAnchorWidth: !customContent && !columns,
    maxHeight: customContent ? 520 : 260,
    dismiss: Boolean(customContent),
  });
  const setOptionPopup = useCallback((node: HTMLDivElement | null) => {
    popupRef.current = node;
    customPopup.refs.setFloating(node);
  }, [customPopup.refs.setFloating]);
  const setRoot = useCallback((node: HTMLDivElement | null) => {
    rootRef.current = node;
    customPopup.refs.setReference(node);
  }, [customPopup.refs.setReference]);
  customOpen.current = popupOpen;
  useEffect(() => { close(); }, [customScope, Boolean(customContent), close]);

  const commit = useCallback((nextValue: string, restoreFocus = true) => {
    if (locked || hidden || fieldHidden || !(form?.isCurrent() ?? true)) return;
    onChange(nextValue);
    close();
    if (restoreFocus) inputRef.current?.focus();
  }, [onChange, close, locked, hidden, fieldHidden, form]);

  useEffect(() => {
    if (!popupOpen || customContent) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !popupRef.current?.contains(target)) close();
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [popupOpen, close, customContent]);

  useEffect(() => { if (locked || fieldHidden || hidden) close(); }, [locked, fieldHidden, hidden, close]);
  // A newly committed or externally hydrated selection should replace any unsaved draft.
  useEffect(() => { setEditing(false); setDraft(''); }, [value]);

  const openAll = () => {
    if (locked || fieldHidden || hidden) return;
    setEditing(false);
    setDraft('');
    setShowAll(true);
    setOpen(true);
    if (!customContent) notifySearch('');
    const selectedIndex = options.findIndex(option => !option.disabled && option.value === value);
    setExplicitHighlight(false);
    setActiveValue(options[selectedIndex >= 0 ? selectedIndex : firstEnabledIndex(options)]?.value);
  };
  const moveActive = (direction: 1 | -1) => {
    if (!open) {
      openAll();
      setExplicitHighlight(true);
      return;
    }
    setExplicitHighlight(true);
    setActiveIndex(nextComboboxIndex(filtered, activeIndex, direction));
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (locked || fieldHidden || hidden || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key === 'Delete' && event.altKey && clearable && value !== '') {
      event.preventDefault(); if (customContent) setCustomSelection(undefined); commit(''); return;
    }
    if (customContent) {
      if (event.key === 'ArrowDown' || event.key === 'Enter') { event.preventDefault(); if (!open) openAll(); }
      else if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); }
      return;
    }
    if (event.key === 'Escape' && !open && keyboard.escapeClearsValue && clearable && value !== '') {
      event.preventDefault(); event.stopPropagation(); commit(''); return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (event.altKey && event.key === 'ArrowUp') { close(); return; }
      if (event.altKey && open) return;
      moveActive(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter') {
      // Prevent the parent Employee <form> from submitting when only combobox text is focused.
      event.preventDefault();
      if (!open) { openAll(); return; }
      if (loading) return;
      if (searchError) {
        retrySearch?.();
        return;
      }
      const option = eligibleOption(filtered, activeValue, loading || Boolean(searchError));
      if (option && !option.disabled) commit(option.value);
      else {
        const exact = exactComboboxOption(filtered, draft);
        if (exact && !explicitHighlight) commit(exact.value);
        else if (activeValue === undefined && !explicitHighlight) {
          const first = filtered.find(item => !item.disabled);
          if (first) commit(first.value);
        }
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      const option = eligibleOption(filtered, activeValue, loading || Boolean(searchError));
      if (open && keyboard.tabSelectsHighlightedOption && explicitHighlight && option) commit(option.value, false);
      else close();
    }
  };

  useEffect(() => {
    if (!customContent && popupOpen && !loading && activeIndex >= 0) scrollOptionIntoView(optionRowId(listId, activeIndex));
  }, [popupOpen, activeIndex, filtered.length, listId, loading, customContent]);

  // On a new result set, preserve identity only; never reuse a stale numeric index.
  // Enter can still accept an automatic first suggestion, but Tab requires explicit highlight.
  useEffect(() => {
    if (!popupOpen || customContent || loading || searchError) return;
    if (activeValue !== undefined && !eligibleOption(filtered, activeValue)) {
      setActiveValue(undefined);
    }
  }, [popupOpen, filtered, customContent, loading, searchError, activeValue]);

  // Keep hook ordering stable even when the field is hidden by its JSX placement.
  // A hidden field must not leave a portal, label or accessible input behind.
  if (hidden) return null;

  return <BsFieldChrome id={inputId} label={label} profileField={profileField ? { ...profileField, combobox: true } : undefined}
    fieldName={fieldName} fieldClassName={fieldClassName} fieldLabelClassName={fieldLabelClassName}
    showErrorMessages={showErrorMessages} onFieldBlur={onFieldBlur} comboboxChrome required={required} errorText={errorText}
    helpText={helpText} layout={layout} size={resolvedSize} className={className} style={style}>
    <div ref={setRoot} onClickCapture={event => {
      if ((event.target as Element).closest('.bs-combobox-trailing button')) close();
    }} className={`bs-combobox bs-combobox-${resolvedSize} ${locked ? 'bs-combobox--disabled' : ''} ${(invalid || errorText) ? 'bs-combobox--invalid' : ''}`}>
      <div className="bs-combobox-frame" style={{
        backgroundColor: style?.backgroundColor,
        color: style?.color,
        borderColor: style?.borderColor,
      }}>
        <input id={inputId} name={fieldName} ref={inputRef} type="text" role="combobox"
          className="bs-combobox-input" autoComplete={autoComplete}
          aria-label={ariaLabel} aria-labelledby={labelledBy} aria-errormessage={errorMessage}
          aria-autocomplete={customContent ? "none" : "list"} aria-haspopup={customContent ? "dialog" : columns ? "grid" : undefined} aria-controls={listId} aria-expanded={popupOpen}
          aria-activedescendant={!customContent && popupOpen && !loading && !searchError && activeIndex >= 0 && filtered[activeIndex] ? optionRowId(listId, activeIndex) : undefined}
          aria-invalid={Boolean(invalid || errorText) || undefined}
          aria-describedby={describedBy}
          aria-required={required || undefined} aria-keyshortcuts={clearable && value !== '' ? "Alt+Delete" : undefined}
          disabled={locked} placeholder={placeholder} value={inputValue}
          onFocus={event => { if (!editing) event.currentTarget.select(); if (keyboard.openOnFocus && !open && !customContent) openAll(); }}
          onClick={event => { if (!editing) event.currentTarget.select(); if (!open) openAll(); }}
          onChange={event => {
            setDraft(event.target.value);
            setEditing(true);
            setShowAll(false);
            setOpen(true);
            const text = event.target.value;
            setExplicitHighlight(false);
            setActiveValue(onSearchTextChange ? undefined : filterComboboxOptions(options, text, false, (option, term) => matchesOption(option, term, columns)).find(option => !option.disabled)?.value);
            if (!customContent) notifySearch(text);
          }}
          onKeyDown={onKeyDown}
          onBlur={event => {
            if (customContent) return;
            const next = event.relatedTarget as Node | null;
            if (next && (rootRef.current?.contains(next) || popupRef.current?.contains(next))) return;
            close();
          }}
        />
        {clearable && value !== '' && !locked && <button type="button" tabIndex={-1} className="bs-combobox-action bs-combobox-clear bs-clear-on-focus"
          aria-label={`Clear ${label || 'selection'}`} title="Clear selection"
          onMouseDown={event => event.preventDefault()} onClick={() => { if (customContent) setCustomSelection(undefined); commit(''); }}>×</button>}
        {(customContent || !onSearchTextChange) && <button type="button" tabIndex={-1} className="bs-combobox-action bs-combobox-toggle"
          aria-label={`Toggle ${label || 'options'}`} aria-expanded={popupOpen} aria-controls={listId}
          aria-haspopup={customContent ? "dialog" : columns ? "grid" : undefined}
          disabled={locked}
          onMouseDown={event => event.preventDefault()}
          onClick={() => { if (open) close(); else openAll(); inputRef.current?.focus(); }}>
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="m3.2 5.8 4.8 4.7 4.8-4.7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>}
        {trailingAction && <span className="bs-combobox-trailing">{trailingAction}</span>}
      </div>
    </div>
    {popupOpen && customContent && <FloatingPortal>
      <FloatingFocusManager context={customPopup.context} modal={false} initialFocus={-1} returnFocus closeOnFocusOut>
        <div {...customPopup.getFloatingProps()} ref={customPopup.refs.setFloating} style={customPopup.floatingStyles}
          id={listId} role="dialog" aria-label={`${label || 'Selection'}`} className="bs-option-table-popup">
          <BsCustomOptionContent key={customSession} render={customContent} currentValue={value} searchText={draft}
            isSelectable={item => Boolean(item && !item.disabled && typeof item.value === 'string' && item.value && typeof item.label === 'string')}
            isCurrent={() => customOpen.current && liveSession.current === customSession && (form?.isCurrent() ?? true)}
            onSelect={item => {
              setCustomSelection({ scope: customScope, item });
              customOpen.current = false;
              commit(item.value);
            }} onClose={() => { customOpen.current = false; close(); inputRef.current?.focus(); }}/>
        </div>
      </FloatingFocusManager>
    </FloatingPortal>}
    {popupOpen && !customContent && typeof document !== 'undefined' && createPortal(
      <div ref={setOptionPopup} className="bs-combobox-popup" style={{ ...customPopup.floatingStyles, visibility: customPopup.isPositioned ? undefined : 'hidden' }}>
        {columns && <BsOptionTable id={listId} label={`${label || 'Selection'} suggestions`}
          columns={columns} groups={[{ rows: loading || searchError ? [] : filtered }]} activeIndex={activeIndex}
          isSelected={option => option.value === value} onHighlight={index => { setExplicitHighlight(true); setActiveIndex(index); }}
          onSelect={option => commit(option.value)} />}
        {!columns && <div id={listId} role="listbox" aria-label={`${label || 'Selection'} suggestions`}>
          {!loading && !searchError && filtered.map((option, index) => <div key={`${option.value}-${index}`} role="option"
            id={optionRowId(listId, index)} aria-selected={option.value === value}
            aria-disabled={option.disabled || undefined}
            className={`bs-combobox-option${index === activeIndex ? ' bs-combobox-option--active' : ''}${option.disabled ? ' bs-combobox-option--disabled' : ''}`}
            onMouseEnter={() => { if (!option.disabled) { setExplicitHighlight(true); setActiveIndex(index); } }}
            onMouseDown={event => event.preventDefault()}
            onClick={() => { if (!option.disabled) commit(option.value); }}>
            <span>{option.label}</span>{option.value === value && <span aria-hidden="true">✓</span>}
          </div>)}
        </div>}
        {loading ? <div className="bs-combobox-notice" role="status">{uiText("LoadingProgress", "Loading…")}</div> :
          searchError ? <div className="bs-combobox-notice">
            <p role="alert">{searchError}</p>
            {retrySearch && <button type="button" onClick={() => {
              inputRef.current?.focus();
              retrySearch();
            }}>{uiText('Retry', 'Retry')}</button>}
          </div> : filtered.length === 0 && <div className="bs-combobox-notice" role="status">{noOptionsMessage}</div>}
      </div>, document.body)}
  </BsFieldChrome>;
}
