import { BsButtonControl } from 'my-bs-controls';
import { useContext, useId, useMemo, useRef, useState, useEffect, useCallback, type Ref } from 'react';
import { BsComboboxControl, BsDropdownControl, BsEntityLookupControl, useBsMessages, useBsSectionActive } from 'my-bs-controls';
import type { BsComboboxControlProps, BsEntityLookupControlProps, BsLookupQuerySource, BsDropdownControlProps } from 'my-bs-controls';
import { BsFormContext, useSchemaFormField } from 'my-bs-controls/forms';
import { useOptionActions } from '../actions/OptionActionHost';
import { EntityManageButton } from '../actions/EntityManageButton';
import { getAccountSessionRevision } from '../../userContext/accountSession';
import { useDropdownOptions, useDropdownOptionQuery } from './DropdownOptionsProvider';
import { readOptionBinding, eagerOptionQueries } from './schemaBinding';
import { optionDropdownItem, optionLookupItem, isSourceOptionItem, type OptionItem, sourceStoredValue, sourceStoredValues } from './contracts';

/** Active mounted fields share the existing provider microtask queue. Section visibility
 * is inherited (including nested collapsed keepMounted sections); no per-form field list. */
function useBinding(fieldName: string) {
  const schema = useSchemaFormField(fieldName);
  const form = useContext(BsFormContext);
  if (!schema) throw Error(`Missing option schema: ${fieldName}`);
  const binding = readOptionBinding(schema, form?.values ?? {});
  const sectionActive = useBsSectionActive();
  if (binding.kind !== 'entity') throw Error(`Missing entity source: ${fieldName}`);
  const active = sectionActive && schema.IsHidden !== true && schema.IncludedInForm !== false;
  const eager = active ? eagerOptionQueries([schema], form?.values ?? {})[0] : undefined;
  return { binding, form, schema, active, eager };
}
function useOrigin(fieldName: string, contextRevision: string, enabled: boolean) {
  const id = useId();
  const accountRevision = getAccountSessionRevision();
  const current = useRef({ contextRevision, enabled });
  current.current = { contextRevision, enabled };
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  return { callerId: id, fieldName, contextRevision, isCurrent: () => alive.current && accountRevision === getAccountSessionRevision() && current.current.enabled && current.current.contextRevision === contextRevision };
}
type LookupProps = Omit<BsEntityLookupControlProps, 'entityKey'> & { fieldName: string; entityKey?: string };
/** Existing BS binding and selection-label cache remain authoritative. */
export function SchemaEntityLookup(props: LookupProps) {
  const { binding, form, schema, active, eager } = useBinding(props.fieldName);
  const cache = useDropdownOptions();
  const actions = useOptionActions();
  const t = useBsMessages();
  const central = !props.inlineQuerySource;
  const disabled = Boolean(props.disabled || props.readOnly || schema.IsDisabled || schema.IsReadOnly || !binding.ready);
  const entityKey = props.entityKey ?? binding.sourceKey;
  const scopeKey = JSON.stringify([binding.sourceKey, binding.filters, form?.instance]);
  const contextKey = JSON.stringify([scopeKey, form?.values[props.fieldName]]);
  const origin = useOrigin(props.fieldName, contextKey, active && !disabled);
  const [actionError, setActionError] = useState('');
  useEffect(() => { setActionError(''); actions.cancelStale(); return () => { queueMicrotask(() => actions.cancelStale()); }; }, [actions, contextKey, disabled, active]);
  const [revision, setRevision] = useState(0);
  const [confirmed, setConfirmed] = useState<{ scope: string; revision: number; item: OptionItem } | null>(null);
  const [openedScope, setOpenedScope] = useState('');
  const onInlineOpen = useCallback((open: boolean) => { setOpenedScope(open ? scopeKey : ''); props.onInlineOpenChange?.(open); }, [scopeKey, props.onInlineOpenChange]);
  useEffect(() => central ? cache.subscribe(binding.sourceKey, () => setRevision(r => r + 1)) : undefined, [cache, binding.sourceKey, central]);
  const value = sourceStoredValue(binding.sourceKey, form?.values[props.fieldName]);
  const picked = confirmed?.scope === scopeKey && confirmed.revision === revision && confirmed.item.value === value ? confirmed.item : undefined;
  const local = useDropdownOptionQuery(central && active && binding.ready && binding.search === 'local' && !disabled && (Boolean(eager) || openedScope === scopeKey)
    ? { sourceKey: binding.sourceKey, filters: binding.filters, mode: 'list' } : null, props.fieldName + '-lookup-list');
  const selected = useDropdownOptionQuery(central && active && binding.ready && binding.search === 'local' && value !== null && !picked
    ? { sourceKey: binding.sourceKey, filters: binding.filters, mode: 'resolve', selectedValues: [value] } : null, props.fieldName + '-lookup-selected');
  const inlineSource = useMemo<BsLookupQuerySource>(() => {
    if (binding.search === 'local') {
      const items = local.result?.hasMore ? [] : [...(local.result?.items ?? [])];
      for (const item of picked ? [picked] : selected.result?.items ?? []) if (!items.some(x => x.value === item.value)) items.push(item);
      return { mode: 'client', items: items.map(optionLookupItem) };
    }
    return { mode: 'server', async search({ text, signal, pageSize }) {
      if (!active || disabled || !binding.ready || text.trim().length < 2) return { items: [], totalCount: 0 };
      const result = await cache.get({ sourceKey: binding.sourceKey, filters: binding.filters, mode: 'search', searchText: text, limit: pageSize }, signal);
      return { items: result.items.map(optionLookupItem), totalCount: result.items.length };
    }, async resolveById(id, signal) {
      const value = sourceStoredValue(binding.sourceKey, id);
      if (value === null || !active || !binding.ready) return null;
      const result = await cache.get({ sourceKey: binding.sourceKey, filters: binding.filters, mode: 'resolve', selectedValues: [value] }, signal);
      return result.items[0] ? optionLookupItem(result.items[0]) : null;
    } };
  }, [cache, binding.sourceKey, JSON.stringify(binding.filters), binding.ready, binding.search, active, disabled, revision, local.result, selected.result, picked]);
  // Keep the previous explicit cascade reset semantics during migration. Parent writes in the form own child resets.
  const filterProps = props.inlineQuerySource ? (props.filters ?? binding.filters) : binding.filters;
  const columns = props.popupColumns ?? schema.OptionColumns?.map(column => ({ ...column, header: t(column.header, column.header) }));
  const issue = actionError || (local.result?.hasMore ? 'Option list exceeds its safe limit; configure server search.' : local.error || selected.error ? String(local.error || selected.error) : '');
  const control = <BsEntityLookupControl {...props} entityKey={entityKey} filters={filterProps} disabled={disabled}
    popupColumns={columns} clearUnavailable={false} onInlineOpenChange={onInlineOpen}
    inputMode={props.inputMode ?? schema.LookupInputMode ?? (central ? 'combobox' : undefined)}
    inlineQuerySource={props.inlineQuerySource ?? (central ? inlineSource : undefined)} pickerFilters={props.pickerFilters ?? { ...binding.filters, ...props.filters }}
    pickerMode={props.pickerMode ?? (['StateByCountry','CityByState','EmployeeManager'].includes(binding.sourceKey) ? 'search-dialog' : 'inline')}
    resetOnFilterChange={props.resetOnFilterChange ?? schema.ResetOnFilterChange ?? !Object.keys(binding.filters).length}
    helpText={issue || props.helpText}
    onLookupClick={props.onLookupClick ?? (binding.actionKey && !props.entityKey ? request => {
      if (!origin.isCurrent()) return;
      try {
        if (!binding.actionKey) throw Error(`Missing lookup ActionKey: ${props.fieldName}`);
        actions.open(binding.actionKey, 'lookup', { ...origin, currentValue: sourceStoredValue(binding.sourceKey, request.currentValue), context: binding.filters, trigger: request.trigger,
          isCurrent: () => origin.isCurrent() && Boolean(form?.isCurrent()),
          acceptSelection: item => isSourceOptionItem(item, { sourceKey: binding.sourceKey, mode: 'list', filters: binding.filters }),
          onSelected: item => {
            // Existing selectQueryItem performs the normal validated form write and caches the confirmed metadata.
            if (binding.search === 'local' && central) setConfirmed({ scope: scopeKey, revision, item });
            request.select(optionLookupItem(item));
          } });
      } catch (error) { setActionError(String(error)); }
    } : undefined)}/>;
  return <>{control}
    {issue && <div role="alert">{issue} {local.error || selected.error ? <BsButtonControl variant="secondary" type="button" onClick={() => { cache.invalidate(binding.sourceKey); }}>{t('Retry', 'Retry')}</BsButtonControl> : null}</div>}</>;
}
interface Common { fieldName: string }
type DropdownRef = { controlRef?: Ref<HTMLDivElement> };
/** Explicit developer data wins; ordinary schema-bound controls share one provider. */
export function SchemaEntityDropdown({ controlRef, ...props }: Omit<BsDropdownControlProps, 'options'> & Common & DropdownRef & { options?: BsDropdownControlProps['options'] }) {
  if (props.options !== undefined || props.binding === 'manual')
    return <BsDropdownControl {...props} ref={controlRef} options={props.options ?? []}/>;
  return <CentralDropdown {...props} controlRef={controlRef} options={[]}/>;
}
export function SchemaEntityCombobox(props: Omit<BsComboboxControlProps, 'options'> & Common & { options?: BsComboboxControlProps['options'] }) {
  if (props.options !== undefined || props.suggestionSearch || props.binding === 'manual')
    return <BsComboboxControl {...props} options={props.options ?? []}/>;
  return <CentralCombobox {...props} options={[]}/>;
}
function useOptionRows(fieldName: string, search: string | null, opened: boolean, nonEditable = false, customContent = false) {
  const { binding, form, schema, active: visible, eager } = useBinding(fieldName);
  const cache = useDropdownOptions();
  const id = useId();
  const values = sourceStoredValues(binding.sourceKey, form?.values[fieldName]);
  const active = !customContent && visible && binding.ready && !nonEditable && !schema.IsDisabled && !schema.IsReadOnly && (opened || Boolean(eager));
  // Opening an editable list with no search text shows a bounded browse list;
  // typing uses the same predefined source without a second paging engine.
  const browse = binding.search === 'server' && opened && (search === null || search.trim() === '');
  const list = useDropdownOptionQuery(active && (binding.search === 'local' || browse) ? { sourceKey: binding.sourceKey, filters: binding.filters, mode: 'list' } : null, id);
  const suggestions = useDropdownOptionQuery(active && binding.search === 'server' && search !== null && search.trim().length >= 2 ? { sourceKey: binding.sourceKey, filters: binding.filters, mode: 'search', searchText: search } : null, id);
  const main = binding.search === 'local' || browse ? list : suggestions;
  const overflow = binding.search === 'local' && Boolean(main.result?.hasMore);
  const missing = values.filter(value => binding.search === 'server' || overflow || !main.result?.items.some(item => item.value === value));
  const tooMany = missing.length > 100;
  const resolve = useDropdownOptionQuery(visible && binding.ready && missing.length > 0 && !tooMany ? { sourceKey: binding.sourceKey, filters: binding.filters, mode: 'resolve', selectedValues: missing } : null, id + '-selected');
  const items: OptionItem[] = overflow ? [] : [...(main.result?.items ?? [])];
  const resolvedRows = resolve.result?.items ?? [];
  const selected = [...items, ...resolvedRows].find(i => i.value === values[0]);
  // Keep selected labels for local lists and closed/browse controls; never inject
  // unrelated saved records into a typed server suggestion list.
  if (binding.search === 'local' || search === null || browse) {
    for (const row of resolve.result?.items ?? []) if (!items.some(i => i.value === row.value)) items.push(row);
  }
  const error = tooMany ? 'Too many selected values to resolve in one request.' : overflow ? 'Option list exceeds its safe limit; configure server search.' : main.error || resolve.error;
  const notice = binding.search === 'server' && main.result?.hasMore ? 'Showing a limited set of options. Type more characters to narrow the results.' : '';
  return { options: items.map(optionDropdownItem), resolvedOptions: resolvedRows.map(optionDropdownItem), label: selected?.displayText, popupContextKey: JSON.stringify([getAccountSessionRevision(), form?.instance, binding.sourceKey, binding.filters, visible]), notice, error: error ? String(error) : '', loading: main.loading || resolve.loading, schema, retry: () => cache.invalidate(binding.sourceKey), binding };
}
function CentralDropdown({controlRef, ...props}: BsDropdownControlProps & Common & DropdownRef) {
  const [opened, setOpened] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const state = useOptionRows(props.fieldName, opened ? text : null, opened, Boolean(props.disabled || props.readOnly), Boolean(props.renderDropdownContent));
  const t = useBsMessages();
  const columns = props.popupColumns ?? state.schema.OptionColumns?.map(column => ({ ...column, header: t(column.header, column.header) }));
  const manage = props.trailingAction !== undefined ? props.trailingAction : state.binding.manageActionKey && !props.multiple && props.type !== 'select2' && props.value === undefined && props.defaultValue === undefined
    ? <EntityManageButton fieldName={props.fieldName} disabled={props.disabled || props.readOnly} onSelected={item => props.onChange?.(item.value, item)}/> : undefined;
  return <><BsDropdownControl {...props} trailingAction={manage} ref={controlRef} popupContextKey={JSON.stringify([state.popupContextKey, props.popupContextKey])} popupColumns={columns} options={state.options} searchMode={!props.renderDropdownContent && state.binding.search === 'server' ? 'external' : props.searchMode} resolvedOptions={state.binding.search === 'server' ? state.resolvedOptions : undefined} searchable={props.searchable ?? state.schema.Searchable ?? true} onSearch={query => { setText(query); props.onSearch?.(query); }} helpText={state.notice || props.helpText} loading={state.loading} onOpenChange={open => { setOpened(open); if (!open) setText(null); props.onOpenChange?.(open); }} disabled={props.disabled || state.schema.IsDisabled || !state.binding.ready} readOnly={props.readOnly || state.schema.IsReadOnly}/>{state.error && <p role="alert">{state.error} <BsButtonControl variant="secondary" type="button" onClick={state.retry}>{t('Retry', 'Retry')}</BsButtonControl></p>}</>;
}
function CentralCombobox(props: BsComboboxControlProps & Common) {
  const [text, setText] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const state = useOptionRows(props.fieldName, opened ? text : null, opened, Boolean(props.disabled || props.readOnly), Boolean(props.renderDropdownContent));
  const t = useBsMessages();
  const columns = props.popupColumns ?? state.schema.OptionColumns?.map(column => ({ ...column, header: t(column.header, column.header) }));
  const manage = props.trailingAction !== undefined ? props.trailingAction : state.binding.manageActionKey && props.value === undefined
    ? <EntityManageButton fieldName={props.fieldName} disabled={props.disabled || props.readOnly || props.hidden} onSelected={item => props.onChange?.(item.value)}/> : undefined;
  return <BsComboboxControl {...props} trailingAction={manage} popupContextKey={JSON.stringify([state.popupContextKey, props.popupContextKey])} popupColumns={columns} options={state.options} onOpenChange={open => { setOpened(open); if (!open) setText(null); props.onOpenChange?.(open); }} fallbackLabel={state.label} loading={state.loading} disabled={props.disabled || state.schema.IsDisabled || !state.binding.ready} readOnly={props.readOnly || state.schema.IsReadOnly}
    suggestionSearch={!props.renderDropdownContent && state.binding.search === 'server' ? { onTextChange: setText, error: state.error, onRetry: state.retry } : undefined}
    helpText={state.error || state.notice || props.helpText}/>;
}
