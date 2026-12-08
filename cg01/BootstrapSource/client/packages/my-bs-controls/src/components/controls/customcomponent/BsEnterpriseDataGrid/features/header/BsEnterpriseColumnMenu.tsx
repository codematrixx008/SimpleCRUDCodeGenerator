import { BS_INTERNAL_AUTO_COMPLETE } from '../../../../basecontrol/BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../../../localization/BsMessagesProvider';
import { formatNumericValue, moneyFormat } from '../../../../shared/numericFormatting';
import { useBsFormatValue } from '../../../../shared/useBsFormatValue';
import { useLayoutEffect, useRef, useState } from 'react';
import { columnMenuPosition } from './columnMenuPosition';
import { ArrowDownAZ, ArrowUpAZ, Check, EyeOff, Filter, Pin, PinOff, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type { BsEnterpriseColumnConfig, BsEnterpriseColumnFilter, BsEnterpriseFilterOperator, BsEnterprisePinSide } from '../../core/types';
import { BsEnterpriseConditionControls, type BsEnterpriseConditionDraft } from '../filtering/BsEnterpriseConditionControls';
import { isValidCondition } from '../filtering/FilterTypeRegistry';
import './BsEnterpriseColumnMenu.css';
interface Props {
  column: BsEnterpriseColumnConfig; canSort: boolean; canFilter: boolean; canCondition?: boolean; canAdvanced?: boolean; canPin: boolean; canHide: boolean; canResize: boolean;
  position: { x: number; y: number }; values: string[];
  sortDirection?: 'asc' | 'desc' | null; pinned?: BsEnterprisePinSide;
  valuesLoading?: boolean; valuesError?: string; valuesTruncated?: boolean;
  filter: BsEnterpriseColumnFilter | undefined; onFilter: (value?: BsEnterpriseColumnFilter) => void;
  onSort: (dir: 'asc' | 'desc' | null) => void; onPin: (side: BsEnterprisePinSide) => void;
  onHide: () => void; onAutoFit: () => void; onAdvanced: () => void; onClose: () => void;
}
export function BsEnterpriseColumnMenu({ column, canSort, canFilter, canCondition = true, canAdvanced = true, canPin, canHide, canResize, position, values, sortDirection, pinned, valuesLoading, valuesError, valuesTruncated, filter, onFilter, onSort, onPin, onHide, onAutoFit, onAdvanced, onClose }: Props) {
  const uiText = useBsMessages();
  const [tab, setTab] = useState<'menu' | 'filters'>('menu');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[] | null>(filter?.selectedValues ?? null);
  const [condition, setCondition] = useState<BsEnterpriseConditionDraft>(() => ({
    operator: filter?.rule?.operator ?? '', value: filter?.rule?.value ?? '', value2: filter?.rule?.value2 ?? ''
  }));
  const conditionRef = useRef<HTMLDetailsElement>(null);
  const valuesRef = useRef<HTMLDetailsElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [placement, setPlacement] = useState({ left: 8, top: 8 });
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const update = () => {
      const rect = menu.getBoundingClientRect();
      const next = columnMenuPosition(position, rect, {
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight,
      });
      setPlacement(previous => previous.left === next.left && previous.top === next.top ? previous : next);
    };
    update();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update);
    observer?.observe(menu);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [position, tab]);
  useLayoutEffect(() => { if (tab === 'menu') closeRef.current?.focus({ preventScroll: true }); }, [tab]);
  const { formatTemporal, formatConfig } = useBsFormatValue();
  function display(v: string) {
    const type = column.dataType;
    if (!v) return uiText('BlankFilterValue', '(Blanks)');
    if (column.displayValueLabel) {
      const label = column.displayValueLabel(v);
      if (label !== v) return label;
    }
    if ((type === 'currency' || column.valueKind === 'currency') && Number.isFinite(Number(v))) {
      return formatNumericValue(Number(v), 'currency', moneyFormat(column.format, formatConfig.temporalFormats?.timeZone));
    }
    return type === 'datetime' || type === 'date' || type === 'time'
      ? formatTemporal(type, v, undefined, column.format,
          column.valueKind === 'localDateTime' ? 'localDateTime' : 'instant') ?? v
      : v;
  }
  const visible = values.filter(v => [display(v), v].some(label => label.toLocaleLowerCase().includes(query.toLocaleLowerCase())));
  const act = (fn: () => void) => { fn(); onClose(); };
  const toggle = (v: string) => setSelected(previous => { const from = previous ?? values; const next = from.includes(v) ? from.filter(x => x !== v) : [...from, v]; return next.length === values.length && !valuesTruncated ? null : next; });
  const validCondition = !canCondition || !condition.operator || isValidCondition({ id: filter?.rule?.id ?? `column-${column.id}`, columnId: column.id, operator: condition.operator as BsEnterpriseFilterOperator, value: condition.value, value2: condition.value2 }, column);
  const openFilters = (section: 'condition' | 'values') => {
    setTab('filters');
    // Both sections are visible; the selected entry receives focus on the next render.
    window.requestAnimationFrame(() => {
      const el = section === 'condition' ? conditionRef.current : valuesRef.current;
      el?.setAttribute('open', ''); el?.querySelector('summary')?.focus();
    });
  };
  const applyFilters = () => {
    if (!validCondition) return;
    const activeRule = canCondition && condition.operator ? {
      id: filter?.rule?.id ?? `column-${column.id}`,
      columnId: column.id,
      operator: condition.operator as BsEnterpriseFilterOperator,
      ...(condition.value ? { value: condition.value } : {}),
      ...(condition.value2 ? { value2: condition.value2 } : {})
    } : undefined;
    const selectedValues = selected === null || selected.length === values.length && !valuesTruncated ? undefined : selected;
    act(() => onFilter(activeRule || selectedValues ? { rule: activeRule, selectedValues } : undefined));
  };
  const reset = () => act(() => onFilter(undefined));
  return <><div className="edg-menu-backdrop" onMouseDown={onClose}/><div ref={menuRef} className="edg-header-menu" style={placement} onKeyDown={event => {
      if (event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      } else if (event.key === 'Tab' && !event.defaultPrevented) {
        const focusable = [...(menuRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]',
        ) ?? [])].filter(element => element.getClientRects().length > 0 && element.tabIndex >= 0);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (first && last && (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
    }} role="dialog" aria-label={uiText('grid.columnMenu', '{{label}} column menu', {label: column.headerName})}>
    <div className="edg-menu-top"><strong>{column.headerName}</strong><button ref={closeRef} type="button" aria-label={uiText("Close", "Close")} onClick={onClose}><X size={15}/></button></div>
    {tab === 'menu' ? <div className="edg-menu-items">
      {canSort && <><button type="button" aria-pressed={sortDirection === 'asc'} onClick={() => act(() => onSort('asc'))}><ArrowUpAZ size={15}/> {uiText("SortAscending", "Sort Ascending")}{sortDirection === 'asc' && <Check className="edg-menu-state" size={14} aria-hidden="true"/>}</button><button type="button" aria-pressed={sortDirection === 'desc'} onClick={() => act(() => onSort('desc'))}><ArrowDownAZ size={15}/> {uiText("SortDescending", "Sort Descending")}{sortDirection === 'desc' && <Check className="edg-menu-state" size={14} aria-hidden="true"/>}</button><button type="button" onClick={() => act(() => onSort(null))}><RotateCcw size={15}/> {uiText("ClearSorting", "Clear Sorting")}</button></>}
      {canFilter && <><hr/>{canCondition && <button type="button" aria-pressed={Boolean(filter?.rule)} onClick={() => openFilters('condition')}><SlidersHorizontal size={15}/> {uiText("FilterByCondition", "Filter by Condition")} {filter?.rule && <Check className="edg-menu-state" size={14} aria-hidden="true"/>}</button>}<button type="button" aria-pressed={Boolean(filter?.selectedValues)} onClick={() => openFilters('values')}><Filter size={15}/> {uiText("FilterByValues", "Filter by Values")} {filter?.selectedValues && <Check className="edg-menu-state" size={14} aria-hidden="true"/>}</button>{canAdvanced && <button type="button" onClick={() => act(onAdvanced)}><SlidersHorizontal size={15}/> {uiText("AdvancedFilterAllColumns", "Advanced Filter (all columns)")}</button>}<button type="button" onClick={reset}><RotateCcw size={15}/> {uiText("ClearColumnFilter", "Clear Column Filter")}</button></>}
      {canPin && <><hr/><button type="button" aria-pressed={pinned === 'left'} onClick={() => act(() => onPin('left'))}><Pin size={15}/> {uiText("PinLeft", "Pin Left")}{pinned === 'left' && <Check className="edg-menu-state" size={14} aria-hidden="true"/>}</button><button type="button" aria-pressed={pinned === 'right'} onClick={() => act(() => onPin('right'))}><Pin size={15}/> {uiText("PinRight", "Pin Right")}{pinned === 'right' && <Check className="edg-menu-state" size={14} aria-hidden="true"/>}</button><button type="button" onClick={() => act(() => onPin(null))}><PinOff size={15}/> {uiText("Unpin", "Unpin")}</button></>}
      <hr/>{canResize && <button type="button" onClick={() => act(onAutoFit)}>{uiText("AutoFitColumnWidth", "↔ Auto-fit Width")}</button>}{canHide && <button type="button" onClick={() => act(onHide)}><EyeOff size={15}/> {uiText("HideColumn", "Hide Column")}</button>}
    </div> : <>
      <div className="edg-menu-filter-panel">
      <button type="button" className="edg-filter-back" onClick={() => setTab('menu')}>{uiText("BackToColumnMenu", "← Back to column menu")}</button>
      {canCondition && <details className="edg-filter-section" ref={conditionRef} open>
        <summary>{uiText("FilterByCondition", "Filter by Condition")} {filter?.rule && <span className="edg-filter-active">●</span>}</summary>
        <div className="edg-filter-section-body">
          <BsEnterpriseConditionControls column={column} draft={condition} onChange={setCondition} allowNone idPrefix={`edg-filter-${column.id}`}/>
          {!validCondition && <p className="edg-filter-error" role="alert">{uiText('InvalidFilterValues', 'Enter valid comparison values before applying.')}</p>}
          <button type="button" className="edg-filter-clear" onClick={() => setCondition({ operator: '', value: '', value2: '' })}>{uiText("ClearCondition", "Clear condition")}</button>
        </div>
      </details>}
      <details className="edg-filter-section" ref={valuesRef} open>
        <summary>{uiText("FilterByValues", "Filter by Values")} {filter?.selectedValues && <span className="edg-filter-active">●</span>}</summary>
        <div className="edg-filter-section-body">
          {valuesLoading && <span role="status">{uiText("LoadingFilterValues", "Loading filter values…")}</span>}{valuesError && <span role="alert">{valuesError}</span>}{valuesTruncated && <span role="status">{uiText("DistinctValuesTruncated", "Showing a subset of distinct values.")}</span>}
          <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label={uiText("SearchFilterValues", "Search filter values")} placeholder={uiText("SearchValues", "Search values...")} value={query} onChange={e => setQuery(e.target.value)}/>
          <label className="edg-values-selectall"><input type="checkbox" disabled={valuesLoading || !!valuesError} checked={selected === null || selected.length === values.length && !valuesTruncated} onChange={e => setSelected(e.target.checked ? null : [])}/> {uiText("SelectAll", "Select All")}</label>
          <div className="edg-menu-values-scroll">{visible.map(v => <label key={v}><input type="checkbox" checked={selected === null || selected.includes(v)} onChange={() => toggle(v)}/><span>{display(v)}</span></label>)}{!visible.length && <span className="edg-filter-no-values">{uiText("NoMatchingValues", "No matching values")}</span>}</div>
          <button type="button" className="edg-filter-clear" onClick={() => { setSelected(null); setQuery(''); }}>{uiText("ClearValuesSelection", "Clear values selection")}</button>
        </div>
      </details>
      </div>
      <div className="edg-menu-apply"><button type="button" onClick={reset}>{uiText("ClearAll", "Clear all")}</button><button type="button" className="edg-blue" disabled={!validCondition || valuesLoading || !!valuesError && selected !== null} onClick={applyFilters}><Check size={14}/> {uiText("Apply", "Apply")}</button></div>
    </>}
  </div></>;
}
