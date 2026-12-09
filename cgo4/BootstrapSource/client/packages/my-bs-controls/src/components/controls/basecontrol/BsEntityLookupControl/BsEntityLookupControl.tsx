import { resolveBsKeyboardOptions } from "../BsCommon/BsKeyboard";
import { BS_INTERNAL_AUTO_COMPLETE } from '../BsCommon/BsAutoComplete';
import { useSchemaFieldHidden, useSchemaFormField } from '../../../../forms/SchemaFormContext';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { bsFieldA11y, useBsControlBinding } from "../BsCommon/BsFormBinding";
import { useCallback,useContext,useEffect,useMemo,useRef,useState } from 'react';
import clsx from 'clsx';
import { BsFormContext } from '../../../../forms/BsFormContext';
import { List, Search } from 'lucide-react';
import { BsFieldChrome } from '../BsCommon/BsCommon';
import { useBsControlDefaults } from '../BsCommon/BsControlConfig';
import { BsClearInputButton } from '../BsCommon/BsInputAffixes';
import { BsComboboxControl } from '../BsComboboxControl/BsComboboxControl';
import { BsDropdownControl } from '../BsDropdownControl/BsDropdownControl';
import './BsEntityLookupControl.css';
import { BsLookupTablePopup } from './BsLookupTablePopup';
import { useBsLookupRuntime } from './BsEntityLookupProvider';
import { bsLookupCascadeOptions,bsLookupFilterKey,bsLookupSameId,bsLookupSelectByString } from './lookupUtils';
import { bsLookupActionAvailable } from './availability';
import type { BsEntityLookupControlProps,BsLookupAction,BsLookupFilters,BsLookupItem,BsLookupQuerySource } from './types';
import { useBsEntityLookup } from './useBsEntityLookup';
import { useBsLookupLabel, useBsLookupPage } from './useBsLookupQuery';
const noFilters: BsLookupFilters = {};
const noItems: BsLookupItem[] = [];
const inlineSearchMinLength = 2;
export function BsEntityLookupControl(props: BsEntityLookupControlProps) {
  const schema = useSchemaFormField(props.fieldName);
  const Adapter = useBsControlDefaults().selectionBindings?.lookup;
  if (props.fieldName && props.entityKey === undefined && props.binding !== 'manual' && props.validationRegistration !== 'presentation' && (schema?.SourceKey || schema?.ChoiceGroupId)) {
    if (!Adapter) throw new Error(`Missing lookup binding for ${props.fieldName}`);
    return <Adapter {...props}/>;
  }
  return <BsEntityLookupControlView {...props}/>;
}
function BsEntityLookupControlView(props: BsEntityLookupControlProps) {
  const uiText = useBsMessages();
  const boundProps = useBsControlBinding(props, "lookup");
  const {
  autoComplete, entityKey = '', label, value: boundValue, onChange = () => {}, id,
  'aria-label': ariaLabel, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, 'aria-errormessage': errorMessage,
  fieldName, fieldClassName, fieldLabelClassName, showErrorMessages, onFieldBlur,
  filters = {}, loadingMode, createContext, lockOnCreate = [],
  enabled = true, disabled = false, readOnly = false, required = false, placeholder = 'Select...',
  clearable = true,
  errorText, helpText, className, layout, searchable = true, inputMode = 'dropdown', allowCreate = false,
  allowEdit = false, allowManage = false, resetOnFilterChange = true, clearUnavailable = true,
  onError, actionsLabel, pickerMode = 'inline', querySort, renderPickerResults, popupColumns,
} = boundProps;
  const defaults = useBsControlDefaults();
  const keyboard = resolveBsKeyboardOptions(boundProps, defaults);
  const selectionKeyboard = { tabSelectsHighlightedOption: keyboard.tabSelectsHighlightedOption, escapeClearsValue: keyboard.escapeClearsValue, deleteClearsSelection: keyboard.deleteClearsSelection, openOnFocus: keyboard.openOnFocus };
  const { definitions, openEditor } = useBsLookupRuntime();
  const value = boundValue ?? '';
  const definition = definitions[entityKey];
  const pickerSource = definition && 'querySource' in definition ? definition.querySource : undefined;
  const querySource = props.inlineQuerySource ?? pickerSource;
  const inlineQueryEnabled = Boolean(querySource && searchable && props.inputMode !== 'dropdown'
    && (!renderPickerResults || props.inputMode === 'combobox'));
  const legacyDefinition = definition && 'load' in definition ? definition : undefined;
  const customResults = pickerSource ? renderPickerResults : undefined;
  const dialogPicker = Boolean(pickerSource) || pickerMode === 'search-dialog';
  const cascade = definition?.cascade;
  const mode = loadingMode ?? cascade?.loadingMode ?? 'server';
  const parentValue = cascade ? (props.pickerFilters ?? filters)[cascade.filterName] : undefined;
  const fieldHidden = useSchemaFieldHidden(fieldName);
  const ready = enabled && (!cascade || (parentValue !== null && parentValue !== undefined && parentValue !== ''));
  // Client mode loads all related options once per enabled-control lifecycle, not per parent change.
  // No application/global cache is used; server mode sends the parent filters to SQL.
  const [pickerOpen, setPickerOpen] = useState(false);
  const legacyPickerFilters = props.inlineQuerySource ? props.pickerFilters ?? filters : filters;
  const loadFilters = cascade && mode === 'client' ? noFilters : legacyPickerFilters;
  const {items:rawItems,loading,loaded,error,refresh} = useBsEntityLookup({entityKey,filters:loadFilters,
    enabled:ready && !fieldHidden && (!querySource || Boolean(legacyDefinition && pickerOpen))});
  const filterKey = bsLookupFilterKey(filters);
  const pickerFilterKey = bsLookupFilterKey(legacyPickerFilters);
  const items = useMemo(() => bsLookupCascadeOptions(rawItems,cascade,mode,legacyPickerFilters), [rawItems,cascade,mode,pickerFilterKey]);
  const previousFilters = useRef(filterKey);
  const [actionBusy, setActionBusy] = useState(false);
  const [customDraft, setCustomDraft] = useState<BsLookupItem>();
  const [pickerDraft, setPickerDraft] = useState(value);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerPage, setPickerPage] = useState(0);
  const [pickerError, setPickerError] = useState('');
  const [queryRevision, setQueryRevision] = useState(0);
  const [inlineDraft, setInlineDraft] = useState<{ text: string | null; scope: string; revision: number }>({
    text: null, scope: filterKey, revision: 0,
  });
  const [picked, setPicked] = useState<{ item: BsLookupItem; source: BsLookupQuerySource; filterKey: string }>();
  const clientItems = useMemo(() => querySource?.mode === 'client'
    ? props.inlineQuerySource ? querySource.items : bsLookupCascadeOptions(querySource.items, cascade, 'client', filters)
    : noItems, [querySource, cascade, filterKey, props.inlineQuerySource]);
  const chosenItem = picked && picked.source === querySource && picked.filterKey === filterKey &&
    bsLookupSameId(picked.item.id, value) ? picked.item : undefined;
  const selection = useBsLookupLabel(querySource, value, chosenItem);
  const pageSize = 12;
  const pickerClientItems = useMemo(() => pickerSource?.mode === 'client' ? bsLookupCascadeOptions(pickerSource.items, cascade, 'client', props.pickerFilters ?? filters) : noItems, [pickerSource, cascade, bsLookupFilterKey(props.pickerFilters ?? filters)]);
  const queryPage = useBsLookupPage(pickerSource, pickerClientItems, {
    open: !customResults && pickerOpen && ready && !disabled && !readOnly && !fieldHidden,
    text: pickerQuery, page: pickerPage, pageSize, filters: props.pickerFilters ?? filters, sort: querySort, revision: queryRevision,
  });
  const pickerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const browseButtonRef = useRef<HTMLButtonElement>(null);
  const wasPickerOpen = useRef(false);
  const selectableItems = useMemo(() => items.filter(x => !x.disabled), [items]);
  const editable = ready && !disabled && !readOnly && !fieldHidden;
  const inlineText = inlineDraft.scope === filterKey ? inlineDraft.text : null;
  const inlineNeedsMoreText = querySource?.mode === 'server' &&
    (inlineText?.trim().length ?? 0) < inlineSearchMinLength;
  const inlinePage = useBsLookupPage(querySource, clientItems, {
    open: inlineQueryEnabled && editable && !pickerOpen && inlineText !== null && !inlineNeedsMoreText,
    text: inlineText ?? '', page: 0, pageSize, filters, sort: querySort,
    revision: inlineDraft.revision, columns: popupColumns,
  });
  const changeInlineText = useCallback((text: string | null) => {
    setInlineDraft(current => current.scope === filterKey && current.text === text
      ? current : { text, scope: filterKey, revision: current.revision + 1 });
  }, [filterKey]);
  const flags: Record<BsLookupAction, boolean> = {create:allowCreate, edit:allowEdit, manage:allowManage};
  const allowed = (action: BsLookupAction) => editable && bsLookupActionAvailable(action, legacyDefinition, flags[action]);
  const canCreate = allowed('create');
  const canEdit = allowed('edit') && value !== '' && selectableItems.some(item => bsLookupSameId(item.id,value));
  const canManage = allowed('manage');
  const actionPresent = canCreate || allowed('edit') || canManage;
  const form = useContext(BsFormContext);
  const ownerKey = JSON.stringify([form?.instance, fieldName, entityKey, filterKey, pickerFilterKey]);
  const selectionKey = JSON.stringify([ownerKey, value, editable]);
  const scope = useRef({ key: selectionKey, generation: 0 });
  if (scope.current.key !== selectionKey) {
    scope.current = { key: selectionKey, generation: scope.current.generation + 1 };
  }
  const ownerGeneration = scope.current.generation;
  const externalPickerRequest = useRef(0);
  const mounted = useRef(true);
  const busy = useRef(false);
  const latest = useRef({ onChange, editable, form });
  latest.current = { onChange, editable, form };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  function captureSelection() {
    const generation = ownerGeneration;
    const origin = form;
    return () => mounted.current && scope.current.generation === generation && latest.current.editable &&
      (origin?.isCurrent() ?? true) && (latest.current.form?.isCurrent() ?? true);
  }

  // Parent dependency changed: old child ID must be cleared, even if the new request is still loading.
  useEffect(() => {
    if (previousFilters.current !== filterKey) {
      previousFilters.current = filterKey;
      if (resetOnFilterChange && value !== '') onChange('');
    }
  }, [filterKey, onChange, resetOnFilterChange, value]);
  // Edit hydration: preserve the ID until corresponding filtered options have completed loading.
  useEffect(() => {
    if (!querySource && loaded && ready && !loading && clearUnavailable && value !== '' &&
        !items.some(item => bsLookupSameId(item.id,value) && !item.disabled)) onChange('');
  }, [querySource,loaded,ready,loading,clearUnavailable,value,items,onChange]);

  const matches = useMemo(() => {
    const query = pickerQuery.toLocaleLowerCase().trim();
    return selectableItems.filter(item => item.text.toLocaleLowerCase().includes(query));
  }, [selectableItems, pickerQuery]);
  const pickerLoading = pickerSource ? queryPage.loading : loading;
  const lookupError = pickerSource ? queryPage.error : error?.message;
  const totalCount = pickerSource ? queryPage.result.totalCount : matches.length;
  const pages = Math.max(1, Math.ceil(totalCount / pageSize));
  const pageItems = pickerSource ? queryPage.result.items
    : matches.slice(pickerPage * pageSize, (pickerPage + 1) * pageSize);
  const selectablePageItems = pickerSource ? pageItems.filter(item => !item.disabled) : selectableItems;
  const draftItem = customResults ? customDraft : selectablePageItems.find(item => bsLookupSameId(item.id, pickerDraft));

  function openPicker() {
    if (!editable || busy.current) return;
    if (props.onLookupClick) {
      changeInlineText(null);
      const isCurrent = captureSelection();
      let committed = false;
      const request = ++externalPickerRequest.current;
      props.onLookupClick({ currentValue: value, filters: { ...filters }, trigger: browseButtonRef.current, select: item => {
        if (committed || request !== externalPickerRequest.current || !isCurrent() || item.disabled) return;
        committed = true;
        selectQueryItem(item);
      } });
      return;
    }
    changeInlineText(null);
    setPickerDraft(value);
    setCustomDraft(undefined);
    setPickerQuery('');
    setPickerPage(0);
    setPickerError('');
    setQueryRevision(current => current + 1);
    setPickerOpen(true);
  }

  function goToPage(page: number) {
    setPickerPage(page);
    setQueryRevision(current => current + 1);
  }

  function selectDraft() {
    if (!editable || busy.current || !draftItem) return;
    if (querySource) selectQueryItem(draftItem);
    else onChange(pickerDraft);
    setPickerOpen(false);
  }

  function selectQueryItem(item: BsLookupItem) {
    if (!captureSelection()() || item.disabled) return;
    if (querySource) setPicked({ item, source: querySource, filterKey });
    latest.current.onChange(item.id);
  }

  function clearSelection() {
    if (!captureSelection()()) return;
    changeInlineText(null);
    setPicked(undefined);
    onChange('');
  }
  // Modal keyboard behavior remains generic; target editors have their own overlay.
  useEffect(() => {
    if (!pickerOpen) return;
    searchRef.current?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.key !== 'Tab' || !pickerRef.current) return;
      const focusable = Array.from(pickerRef.current.querySelectorAll<HTMLElement>(
        'input:not(:disabled),button:not(:disabled),[tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {event.preventDefault();last.focus();}
      else if (!event.shiftKey && document.activeElement === last) {event.preventDefault();first.focus();}
    }
    document.addEventListener('keydown',handleKey);
    return () => document.removeEventListener('keydown',handleKey);
  }, [pickerOpen, actionBusy]);
  // Restore focus to the picker trigger when a dialog closes (Escape/Cancel/Select).
  useEffect(() => {
    if (pickerOpen) { wasPickerOpen.current = true; return; }
    if (wasPickerOpen.current) {
      wasPickerOpen.current = false;
      browseButtonRef.current?.focus();
    }
  }, [pickerOpen]);
  // Close both search surfaces when their parent scope changes.
  useEffect(() => {
    setPickerOpen(false);
    changeInlineText(null);
  }, [changeInlineText, ownerKey]);
  useEffect(() => {
    if (!editable) setPickerOpen(false);
  }, [editable]);

  async function pickerEdit(action: 'create' | 'edit') {
    if (busy.current || !editable) return;
    const chosen = selectableItems.find(item => bsLookupSameId(item.id,pickerDraft));
    if (action === 'edit' && !chosen) return;
    if (action === 'create' && !allowed('create'))return;
    if (action === 'edit' && !allowed('edit'))return;
    const isCurrent = captureSelection();
    busy.current = true;
    setActionBusy(true);setPickerError('');
    try {
      const saved=await openEditor({entityKey,mode:action,
        id:action==='edit' ? chosen?.recordId ?? chosen?.id : undefined,
        context:{...(createContext ?? filters)},lockedContextFields:action==='create'?[...lockOnCreate]:[]});
      if (saved === null || !isCurrent()) return;
      const fresh=await refresh();
      if (!isCurrent()) return;
      const found=bsLookupCascadeOptions(fresh,cascade,mode,filters).find(item=>(bsLookupSameId(item.id,saved.id) || bsLookupSameId(item.recordId ?? '',saved.id)) && !item.disabled);
      setPickerDraft(found?.id ?? '');
    } catch (e) {
      if (isCurrent()) { const error = e instanceof Error ? e : new Error(String(e)); setPickerError(error.message); onError?.(error); }
    } finally { busy.current = false; if (mounted.current) setActionBusy(false); }
  }

  async function execute(action: BsLookupAction) {
    if (busy.current || !allowed(action)) return;
    if (action === 'edit' && !canEdit) return;
    if (action === 'manage') {
      try {
        if (legacyDefinition?.onManage) legacyDefinition.onManage({entityKey,selectedId:value});
        else if (legacyDefinition?.managePath && typeof window !== 'undefined')
          window.open(legacyDefinition.managePath,'_blank','noopener,noreferrer');
      } catch (caught) { onError?.(caught instanceof Error ? caught : new Error(String(caught))); }
      return;
    }
    setActionBusy(true);
    const isCurrent = captureSelection();
    busy.current = true;
    try {
      const result = await openEditor({
        entityKey,mode:action,id:action==='edit'?(selectableItems.find(item => bsLookupSameId(item.id,value))?.recordId ?? value):undefined,
        context:{...(createContext ?? filters)},lockedContextFields:action==='create'?[...lockOnCreate]:[],
      });
      if (result === null) return;
      // Don't select stale results if the parent relationship changed during editing.
      if (!isCurrent()) return;
      const fresh = await refresh();
      if (!isCurrent()) return;
      const found = bsLookupCascadeOptions(fresh,cascade,mode,filters).find(item => (bsLookupSameId(item.id, result.id) || bsLookupSameId(item.recordId ?? '',result.id)) && !item.disabled);
      latest.current.onChange(found?.id ?? '');
    } catch (caught) { if (isCurrent()) onError?.(caught instanceof Error ? caught : new Error(String(caught))); }
    finally { busy.current = false; if (mounted.current) setActionBusy(false); }
  }
  const queryFieldError = errorText || selection.error;
  const queryPlaceholder = value === '' ? placeholder
    : selection.loading ? 'Loading selected record…' : 'Selected record unavailable';

  if (fieldHidden) return null;
  return <div className={`bs-entity-lookup ${className ?? ''}`}>
    <div className="bs-entity-lookup-main">
      <div className="bs-entity-lookup-field">
        {inlineQueryEnabled ? <BsComboboxControl key={filterKey} validationRegistration="presentation" autoComplete={autoComplete} {...selectionKeyboard}
          id={id} aria-label={ariaLabel} aria-labelledby={labelledBy} aria-describedby={describedBy} aria-errormessage={errorMessage}
          label={label} fieldName={fieldName} fieldClassName={fieldClassName}
          fieldLabelClassName={fieldLabelClassName} showErrorMessages={showErrorMessages}
          onFieldBlur={onFieldBlur} value={String(value)} fallbackLabel={selection.item?.text}
          onChange={next => {
            if (next === '') clearSelection();
            else {
              const item = inlinePage.result.items.find(option => bsLookupSameId(option.id, next));
              if (item) selectQueryItem(item);
            }
          }}
          options={inlinePage.result.items.map(item => ({
            value: String(item.id), label: item.text, disabled: item.disabled, cells: item.cells,
          }))}
          popupColumns={popupColumns} loading={inlinePage.loading} clearable={clearable}
          disabled={!ready || disabled} readOnly={readOnly} required={required}
          placeholder={queryPlaceholder} errorText={queryFieldError} helpText={helpText} layout={layout}
          noOptionsMessage={inlineNeedsMoreText
            ? uiText('LookupMinimumSearchLength', 'Type at least two characters.')
            : uiText('NoMatchingRecords', 'No matching records.')}
          onOpenChange={props.onInlineOpenChange}
          suggestionSearch={{ onTextChange: changeInlineText, error: inlinePage.error, onRetry: inlinePage.retry }}
          trailingAction={editable ? <button
            ref={browseButtonRef} type="button" className="bs-entity-lookup-browse"
            aria-label={`Browse ${label || entityKey}`} title="Search / Select" aria-haspopup="dialog"
            onClick={openPicker}>
            <Search aria-hidden="true" size={13} strokeWidth={1.8} />
          </button> : undefined}
        /> : querySource ? (
          <BsFieldChrome
            id={id} label={label} fieldName={fieldName} fieldClassName={fieldClassName}
            fieldLabelClassName={fieldLabelClassName} showErrorMessages={showErrorMessages}
            onFieldBlur={onFieldBlur} required={required} layout={layout} comboboxChrome
            helpText={helpText} errorText={queryFieldError}
          >
            {/* Reuse the AppChoices frame and actions for the read-only picker field. */}
            <div className={clsx('bs-combobox', `bs-combobox-${defaults.size}`,
              !editable && 'bs-combobox--disabled', queryFieldError && 'bs-combobox--invalid')}>
              <div className="bs-combobox-frame">
                <input
                  {...bsFieldA11y({
                    fieldName, label, required, helpText, showErrorMessages, errorText: queryFieldError,
                    'aria-label': ariaLabel, 'aria-labelledby': labelledBy,
                    'aria-describedby': describedBy, 'aria-errormessage': errorMessage,
                  }, id!, defaults)}
                  id={id} name={fieldName} type="text" autoComplete={autoComplete}
                  className="bs-combobox-input" aria-invalid={Boolean(queryFieldError) || undefined}
                  value={selection.item?.text ?? ''} placeholder={queryPlaceholder}
                  readOnly disabled={!ready || disabled}
                  aria-keyshortcuts={editable ? "Alt+ArrowDown Alt+Delete" : undefined}
                  onKeyDown={event => {
                    if (!editable || event.defaultPrevented || event.nativeEvent.isComposing) return;
                    if ((event.key === 'Delete' && event.altKey || keyboard.deleteClearsSelection && (event.key === 'Delete' || event.key === 'Backspace')) && clearable && value !== '') {
                      event.preventDefault(); clearSelection();
                    } else if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown' && event.altKey) {
                      event.preventDefault(); openPicker();
                    }
                  }}
                />
                {editable && (
                  <span className="bs-combobox-trailing">
                    {value !== '' && clearable && (
                      <BsClearInputButton skipTab className="bs-combobox-action" label={`Clear ${label || entityKey}`}
                        onClear={clearSelection} />
                    )}
                    {popupColumns?.length ? <BsLookupTablePopup key={filterKey}
                      id={id!} label={label || entityKey} columns={popupColumns} source={querySource}
                      clientItems={clientItems} filters={filters} sort={querySort} disabled={pickerOpen}
                      value={value} onSelect={selectQueryItem} /> : null}
                    <button ref={browseButtonRef} type="button" aria-label={`Browse ${label || entityKey}`}
                      title="Search / Select" aria-haspopup="dialog" onClick={openPicker}>
                      <Search aria-hidden="true" size={13} strokeWidth={1.8} />
                    </button>
                  </span>
                )}
              </div>
            </div>
          </BsFieldChrome>
        ) : inputMode === 'combobox' ? <BsComboboxControl validationRegistration="presentation" autoComplete={autoComplete} {...selectionKeyboard}
          id={id} aria-label={ariaLabel} aria-labelledby={labelledBy} aria-describedby={describedBy} aria-errormessage={errorMessage}
          label={label} fieldName={fieldName} fieldClassName={fieldClassName}
          fieldLabelClassName={fieldLabelClassName} showErrorMessages={showErrorMessages}
          onFieldBlur={onFieldBlur} value={String(value)}
          onChange={next => onChange(bsLookupSelectByString(items,next))}
          options={items.map((item: BsLookupItem) => ({value:String(item.id),label:item.text,disabled:item.disabled,cells:item.cells}))}
          popupColumns={popupColumns}
          fallbackLabel={entityKey === 'app-choices' ? String(value) : undefined}
          disabled={!editable || actionBusy} required={required}
          placeholder={placeholder} errorText={errorText || error?.message}
          helpText={helpText} layout={layout}
          loading={loading} clearable={clearable}
          noOptionsMessage={ready ? 'No matching records' : 'Select a parent value first'}
          trailingAction={pickerMode === 'search-dialog' ? <button
            ref={browseButtonRef} type="button" className="bs-entity-lookup-browse"
            aria-label={`Search / Select ${label || entityKey}`} title={`Search / Select ${label || entityKey}`}
            disabled={!editable || actionBusy || loading}
            onClick={openPicker}>
            <Search aria-hidden="true" size={13} strokeWidth={1.8} />
          </button> : undefined}
        /> : <BsDropdownControl validationRegistration="presentation" autoComplete={autoComplete} {...selectionKeyboard}
          id={id} aria-label={ariaLabel} aria-labelledby={labelledBy} aria-describedby={describedBy} aria-errormessage={errorMessage}
          label={label} fieldName={fieldName} fieldClassName={fieldClassName}
          fieldLabelClassName={fieldLabelClassName} showErrorMessages={showErrorMessages}
          onFieldBlur={onFieldBlur} value={value === '' ? '' : String(value)}
          onChange={(next) => onChange(typeof next === 'string' ? bsLookupSelectByString(items,next) : '')}
          options={items.map((item: BsLookupItem) => ({value:String(item.id),label:item.text,disabled:item.disabled,cells:item.cells}))}
          popupColumns={popupColumns}
          disabled={!editable || loading || actionBusy} required={required}
          placeholder={placeholder} errorText={errorText || error?.message}
          helpText={helpText} layout={layout} searchable={searchable}
          loading={loading} clearable={clearable}
          noOptionsMessage={ready?'No matching records':'Select a parent value first'}
          trailingAction={pickerMode === 'search-dialog' && editable ? <button ref={browseButtonRef} type="button"
            className="bs-entity-lookup-browse" aria-label={uiText('BrowseLookupEntity', 'Browse {{entity}}', { entity: String(label || entityKey) })}
            title="Search / Select" disabled={actionBusy || loading} onClick={openPicker}>
            <Search aria-hidden="true" size={13} strokeWidth={1.8}/>
          </button> : undefined}
        />}
      </div>
      {pickerMode==='inline' && actionPresent && <div className="bs-entity-lookup-actions" aria-label={`${label || entityKey} actions`}>
        {actionsLabel}
        {canCreate && <button type="button" title="Add New" aria-label={`Add ${label||entityKey}`} disabled={actionBusy||loading} onClick={() => void execute('create')}>+</button>}
        {allowed('edit') && <button type="button" title="Edit Selected" aria-label={`Edit ${label||entityKey}`} disabled={actionBusy||loading||!canEdit} onClick={() => void execute('edit')}>✎</button>}
        {canManage && <button type="button" title="Manage" aria-label={`Manage ${label||entityKey}`} disabled={actionBusy} onClick={() => void execute('manage')}><List aria-hidden="true" size={13} strokeWidth={1.8}/></button>}
      </div>}
    </div>
    {dialogPicker && pickerOpen && editable && <div className="bs-entity-picker-overlay" role="presentation">
      <div className="bs-entity-picker-dialog" ref={pickerRef} role="dialog" aria-modal="true" aria-label={uiText('ChooseLookupEntity', 'Choose {{entity}}', { entity: String(label || entityKey) })}
        onKeyDown={event=>{
          if (event.defaultPrevented || event.nativeEvent.isComposing) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            if (!busy.current) setPickerOpen(false);
            return;
          }
          // Search input belongs to a parent form, but Enter on the dialog's buttons must work.
          if (event.key==='Enter' && event.target===searchRef.current) event.preventDefault();
        }}>
        <div className="bs-entity-picker-header">
          <strong>{uiText('ChooseLookupEntity', 'Choose {{entity}}', { entity: String(label || entityKey) })}</strong>
          <button type="button" aria-label={uiText('CloseLookup', 'Close lookup')} disabled={actionBusy} onClick={()=>setPickerOpen(false)}>×</button>
        </div>
        <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} ref={searchRef} type="search" aria-label={uiText('SearchLookupEntity', 'Search {{entity}}', { entity: String(label || entityKey) })} placeholder="Search..."
          value={pickerQuery} onChange={event => { setPickerQuery(event.target.value); goToPage(0); }} />
        {customResults ? customResults({
          search: pickerQuery, draft: pickerDraft,
          onDraftChange: item => {
            if (item.disabled) return;
            setCustomDraft(item);
            setPickerDraft(item.id);
          },
        }) : <>
        {pickerLoading && <p role="status">{uiText("LoadingProgress", "Loading…")}</p>}
        {(pickerError || lookupError) && <p role="alert" className="bs-entity-picker-error">{pickerError || lookupError}</p>}
        {pickerSource && lookupError && <button type="button" className="bs-entity-lookup-retry" onClick={queryPage.retry}>{uiText('RetrySearch', 'Retry search')}</button>}
        <div className="bs-entity-picker-list" role="radiogroup" aria-label={uiText('LookupEntityResults', '{{entity}} results', { entity: String(label || entityKey) })}>
          {!pickerLoading && !lookupError && totalCount === 0 && <p>No matching records.</p>}
          {pageItems.map(item => <label key={String(item.id)} className="bs-entity-picker-row">
            <input type="radio" name={`${id}-picker-choice`} disabled={item.disabled} checked={bsLookupSameId(pickerDraft,item.id)}
              onChange={()=>setPickerDraft(item.id)} />
            <span>{item.text}</span>
          </label>)}
        </div>
        <div className="bs-entity-picker-pages">
          <button type="button" disabled={pickerPage === 0 || Boolean(pickerSource && pickerLoading)} onClick={() => goToPage(pickerPage - 1)}>{uiText("Previous", "Previous")}</button>
          <span>{pickerSource && (pickerLoading || lookupError) ? `Page ${pickerPage + 1}` : `Page ${pickerPage + 1} / ${pages}`}</span>
          <button type="button" disabled={pickerPage >= pages - 1} onClick={() => goToPage(pickerPage + 1)}>{uiText("Next", "Next")}</button>
        </div>
        </>}
        <div className="bs-entity-picker-actions">
          {canCreate && <button type="button" disabled={actionBusy} onClick={()=>void pickerEdit('create')}>{uiText("Add", "Add")}</button>}
          {allowed('edit') && <button type="button" disabled={!selectableItems.some(x=>bsLookupSameId(x.id,pickerDraft))||actionBusy}
            onClick={()=>void pickerEdit('edit')}>{uiText("Edit", "Edit")}</button>}
          <span className="bs-entity-picker-spacer" />
          <button type="button" disabled={actionBusy} onClick={()=>setPickerOpen(false)}>{uiText("Cancel", "Cancel")}</button>
          <button type="button" disabled={actionBusy || !draftItem} onClick={selectDraft}>{uiText("Select", "Select")}</button>
        </div>
      </div>
    </div>}
    {querySource && selection.error && <button type="button" className="bs-entity-lookup-retry"
      onClick={selection.retry}>Retry selected record</button>}
    {error && ready && <button type="button" className="bs-entity-lookup-retry" onClick={() => void refresh().catch(caught => onError?.(caught instanceof Error ? caught : new Error(String(caught))))}>Retry lookup</button>}
  </div>;
}
