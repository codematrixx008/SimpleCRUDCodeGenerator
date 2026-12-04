import { BsButtonControl } from 'my-bs-controls';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useBsMessages } from 'my-bs-controls';
import { BsDataGrid, bsInitialGridState, type BsEnterpriseGridConfig, type BsEnterpriseGridRow, type BsEnterpriseGridQuery, type BsEnterpriseFilterRule, type BsGridByIdContextIds } from 'my-bs-controls/enterprise-grid';
import type { OptionPopupProps } from './OptionActionHost';
import type { OptionItem } from '../dropdownOptions/contracts';
const criteriaKey = (view: { page: number; pageSize: number; search: string; sort: unknown; filters: unknown }) => JSON.stringify([view.page, view.pageSize, view.search, view.sort, view.filters]);
const config: BsEnterpriseGridConfig = { mode: 'server-pagination', pageSize: 12, pageSizeOptions: [12, 25, 50], height: 360, showToolbar: true, density: 'compact', readOnly: true,
  rowClickSelection: true, features: { selection: true, editing: false, importing: false, exporting: false, printing: false, rowContextMenu: false, columnChooser: false } };
/** Thin chooser adapter over the same GridId/EnterpriseDataGrid used by Lists. No inline projection or manual query. */
export function GridLookupPopup({ gridId, contextIds, activeColumn, toItem, onComplete, currentValue, fixedParent, managementActions, managementBusy = false }: OptionPopupProps & {
  gridId: number; contextIds?: BsGridByIdContextIds; activeColumn?: string;
  fixedParent?: { column: string; value: number };
  /** Only an independently registered management popup supplies explicit footer commands. */
  managementActions?: (item: OptionItem | null) => ReactNode;
  managementBusy?: boolean;
  toItem: (row: BsEnterpriseGridRow) => OptionItem | null;
}) {
  const t = useBsMessages();
  const [view, setView] = useState(() => bsInitialGridState([], config));
  const [draft, setDraft] = useState<OptionItem | null>(null);
  const accepted = useRef<readonly BsEnterpriseGridRow[]>([]);
  const initialSelection = useRef(true);
  const currentCriteria = useRef(criteriaKey(view));
  currentCriteria.current = criteriaKey(view);
  const mapRemoteQuery = useCallback((query: BsEnterpriseGridQuery): BsEnterpriseGridQuery => {
    const tagged = { ...query, queryTag: criteriaKey(query) };
    const rules: BsEnterpriseFilterRule[] = [];
    if (activeColumn) rules.push({ id: 'chooser-active', columnId: activeColumn, operator: 'isTrue' });
    if (fixedParent) rules.push({ id: 'chooser-parent', columnId: fixedParent.column, operator: 'equals', value: String(fixedParent.value) });
    if (!rules.length) return tagged;
    return { ...tagged, criteriaAdvanced: { id: 'chooser-fixed', combinator: 'and', rules: [...rules, ...(query.criteriaAdvanced ? [query.criteriaAdvanced] : [])] } };
  }, [activeColumn, fixedParent?.column, fixedParent?.value]);
  const choose = (row: BsEnterpriseGridRow) => {
    if (!accepted.current.includes(row)) return null;
    const item = toItem(row);
    return item && !item.disabled ? item : null;
  };
  return <>
    <BsDataGrid mode="gridId" gridId={gridId} contextIds={contextIds} fillViewport={false} config={config}
      gridState={view} onStateChange={(next, meta) => {
        if (meta?.viewportOnly) { setView(next); return; }
        const changed = criteriaKey(next) !== currentCriteria.current;
        currentCriteria.current = criteriaKey(next);
        if (changed) { initialSelection.current = false; accepted.current = []; setDraft(null); }
        else {
          const selected = next.selectedRowIds.length === 1 ? accepted.current.map(toItem).find(item => item && String(item.id) === next.selectedRowIds[0] && (managementActions || !item.disabled)) : null;
          setDraft(selected ?? null);
        }
        setView(changed ? { ...next, selectedRowIds: [] } : next);
      }} mapRemoteQuery={mapRemoteQuery}
      onPageAccepted={event => {
        if (event.request.queryTag !== currentCriteria.current) return;
        accepted.current = event.rows;
        const selected = initialSelection.current && currentValue !== null
          ? event.rows.map(toItem).find(item => item && (managementActions || !item.disabled) && item.value === currentValue) ?? null : null;
        initialSelection.current = false;
        setDraft(selected);
        setView(previous => {
          const selectedRowIds = selected ? [String(selected.id)] : [];
          return previous.selectedRowIds.join() === selectedRowIds.join() ? previous : { ...previous, selectedRowIds };
        });
      }}
      onPageError={event => { if (event.request.queryTag === currentCriteria.current) { accepted.current = []; setDraft(null); setView(previous => previous.selectedRowIds.length ? { ...previous, selectedRowIds: [] } : previous); } }}
      onRowDoubleClick={row => { const item = choose(row); if (item && !managementBusy) onComplete({ status: 'selected', item }); }}/>
    <footer className="app-actions app-actions-end">
      {managementActions?.(draft)}
      <BsButtonControl variant="primary" type="button" className="btn btn-primary" disabled={!draft || draft.disabled || managementBusy} onClick={() => { if (!draft) return; const item = accepted.current.map(toItem).find(item => item && !item.disabled && item.id === draft.id && item.value === draft.value); if (item) onComplete({ status: 'selected', item }); }}>{t('Select', 'Select')}</BsButtonControl>
      <BsButtonControl variant="secondary" type="button" className="btn btn-secondary" disabled={managementBusy} onClick={() => onComplete({ status: 'cancelled' })}>{t('Cancel', 'Cancel')}</BsButtonControl>
    </footer>
  </>;
}
