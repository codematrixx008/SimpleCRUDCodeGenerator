import { BS_INTERNAL_AUTO_COMPLETE } from '../../../basecontrol/BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../../localization/BsMessagesProvider';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import { ArrowDownAZ, ArrowUpAZ, SlidersHorizontal, X } from 'lucide-react';
import type { BsMenuItem } from '../../BsActionMenu/BsActionMenu';
import { BsSectionToolbar, resolveBsSectionActions, type BsSectionActionSchema, type BsSectionActionHandler } from '../../BsSections/BsSectionToolbar';
import { type BsToolbarAction, bsActionMenuItems, bsQuickAccessActions } from '../../BsActionToolbar/BsActionTypes';
import { ActionId, BS_GRID_FILTER_ICONS, bsStandardAction } from '../../../../../page-framework/toolbar/BsStandardActionCatalog';
import type { BsEnterpriseColumnConfig, BsEnterpriseColumnInput, BsEnterpriseGridApi, BsEnterpriseGridRow, BsEnterpriseGridState, BsEnterpriseFilterGroup, BsEnterpriseFilterRule, BsEnterpriseSortDirection } from 'my-bs-controls/enterprise-grid';
import type { BsAppliedGridSearch, BsGridFilterClearMode, BsGridToolbarCapabilities, BsGridDownloadFormat } from '../core/types';
import { getAppliedGridFilters } from '../core/getAppliedGridFilters';
import { bsReadSchemaColumn } from '../core/types';
import './BsGridToolbar.css';
import { BsGridSettingsDialog } from '../settings/BsGridSettingsDialog';
import { BsStandardColumnChooserDialog } from './BsStandardColumnChooserDialog';

type Panel = 'filters' | 'sorting' | null;
interface Props {
  gridRef: RefObject<BsEnterpriseGridApi<BsEnterpriseGridRow> | null>;
  state: BsEnterpriseGridState | null;
  /** An external search owner supplies the current text. Column filters still work. */
  searchTextReadOnly?: boolean;
  filterActionMode?: 'summary' | 'clear';
  appliedGridSearch?: BsAppliedGridSearch;
  onClearAppliedFilters?: (mode: BsGridFilterClearMode) => Promise<boolean>;
  columns: BsEnterpriseColumnInput<any>[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (ids: string[]) => void;
  /** Availability, independent of mutation permissions and registration. */
  disabled?: boolean;
  allowEdit?: boolean;
  allowExport?: boolean;
  /** Per-action visibility supplied by a section grid's action policy. */
  sectionMutationVisibility?: Readonly<Partial<Record<'add' | 'edit' | 'delete', boolean>>>;
  /** Reporting mode: omit mutation commands rather than disabling them. */
  readOnly?: boolean;
  capabilities?: BsGridToolbarCapabilities;
  onRefresh?: () => void;
  onChooseColumns?: () => void;
  variant?: 'page' | 'section';
  title?: string;
  recordLabel?: string;
  onExport?: () => void;
  onDownloadExport?: (format?: BsGridDownloadFormat) => void;
  downloadExportFormats?: readonly BsGridDownloadFormat[];
  defaultVerticalAlign?: 'top' | 'middle' | 'bottom';
  visibleQuickActions?: number;
  menuItemsRef?: MutableRefObject<BsMenuItem[]>;
  /** Optional numeric action membership for page or section; section custom IDs remain strings. */
  toolbarActionIds?: readonly number[];
  /** Additional schema-driven commands when this toolbar belongs to a SectionList. */
  sectionActions?: readonly BsSectionActionSchema[];
  onSectionAction?: BsSectionActionHandler;
}

/** Legacy section custom IDs only; built-in toolbar IDs remain numeric end-to-end. */
const LEGACY_SECTION_ACTION_IDS: Readonly<Record<string, ActionId>> = {
  add: ActionId.Add,
  edit: ActionId.Edit,
  delete: ActionId.Delete,
  search: ActionId.Search,
  filter: ActionId.Filter,
  sort: ActionId.Sort,
  'choose-columns': ActionId.ChooseColumns,
  settings: ActionId.Settings,
  export: ActionId.ExportCsv,
  print: ActionId.Print,
  refresh: ActionId.Refresh,
  advanced: ActionId.AdvancedFilter,
  'export-json': ActionId.ExportJson,
  'export-xls': ActionId.ExportXls,
};

const SECTION_UTILITY_QUICK_ORDER: Readonly<Partial<Record<ActionId, number>>> = {
  [ActionId.ExportCsv]: 7,
  [ActionId.Print]: 8,
  [ActionId.Refresh]: 9,
};

function describeRule(rule: BsEnterpriseFilterRule, columns: BsEnterpriseColumnConfig[]): string {
  const label = columns.find(col => col.id === rule.columnId)?.headerName ?? rule.columnId;
  const operators: Record<string, string> = { equals: '=', notEquals: '≠', contains: 'contains', notContains: 'does not contain', startsWith: 'starts with', endsWith: 'ends with', gt: '>', gte: '≥', lt: '<', lte: '≤', between: 'between', notBetween: 'not between', isEmpty: 'is empty', isNotEmpty: 'is not empty', isTrue: 'is true', isFalse: 'is false', today: 'today', yesterday: 'yesterday', tomorrow: 'tomorrow', thisWeek: 'this week', lastWeek: 'last week', thisMonth: 'this month', lastMonth: 'last month', thisYear: 'this year', lastYear: 'last year' };
  return `${label} ${operators[rule.operator] ?? rule.operator}${rule.value !== undefined && rule.value !== '' ? ` ${rule.value}` : ''}${['between', 'notBetween'].includes(rule.operator) ? ` and ${rule.value2 ?? ''}` : ''}`;
}
function describeGroup(group: BsEnterpriseFilterGroup, columns: BsEnterpriseColumnConfig[]): string {
  return group.rules.map(entry => 'rules' in entry ? `(${describeGroup(entry, columns)})` : describeRule(entry, columns)).join(` ${group.combinator.toUpperCase()} `);
}
function advancedRules(group: BsEnterpriseFilterGroup): BsEnterpriseFilterRule[] {
  return group.rules.flatMap(entry => 'rules' in entry ? advancedRules(entry) : [entry]);
}
function withoutAdvancedRule(group: BsEnterpriseFilterGroup, ruleId: string): BsEnterpriseFilterGroup {
  const rules: BsEnterpriseFilterGroup['rules'] = [];
  for (const entry of group.rules) {
    if (!('rules' in entry)) {
      if (entry.id !== ruleId) rules.push(entry);
    } else {
      const nested = withoutAdvancedRule(entry, ruleId);
      if (nested.rules.length) rules.push(nested);
    }
  }
  return { ...group, rules };
}

/** Reference page actions. Never imported by BsBaseDataGrid. */
export function BsGridToolbar({ gridRef, state, searchTextReadOnly = false, filterActionMode = 'clear', appliedGridSearch, onClearAppliedFilters, columns: columnInputs, onAdd, onEdit, onDelete, disabled = false, allowEdit = true, allowExport = true, readOnly = false, capabilities, onRefresh, onChooseColumns, variant = 'page', sectionMutationVisibility, title = 'Records', recordLabel = title, onExport, onDownloadExport, downloadExportFormats, defaultVerticalAlign = 'top', visibleQuickActions = 7, menuItemsRef, toolbarActionIds, sectionActions: extraSectionActions, onSectionAction }: Props) {
  const uiText = useBsMessages();
  const translate = useBsMessages();
  const columns = useMemo(() => columnInputs.map(c => 'ColumnName' in c ? bsReadSchemaColumn(c) : c), [columnInputs]);
  const editAllowed=allowEdit,exportAllowed=allowExport;
  const [panel, setPanel] = useState<Panel>(null);
  const [settingsState, setSettingsState] = useState<BsEnterpriseGridState | null>(null);
  const [chooserState, setChooserState] = useState<BsEnterpriseGridState | null>(null);
  useEffect(() => {
    if (disabled) { setPanel(null); setSettingsState(null); setChooserState(null); }
  }, [disabled]);
  const openColumnChooser = () => { if(onChooseColumns)onChooseColumns();else {const snapshot=gridRef.current?.getState();if(snapshot)setChooserState(snapshot);} };
  const openSettings = () => { const snapshot = gridRef.current?.getState(); if (snapshot) { setPanel(null); setSettingsState(snapshot); } };
  const [clearing, setClearing] = useState(false);
  const clearAppliedFilters = async (mode: BsGridFilterClearMode) => {
    if (!onClearAppliedFilters || clearing) return;
    setClearing(true);
    try {
      if (await onClearAppliedFilters(mode) && mode === 'all') setPanel(null);
    } finally {
      setClearing(false);
    }
  };
  const clearAllGridFilters = () => {
    if (appliedGridSearch && onClearAppliedFilters) {
      void clearAppliedFilters('all');
      return;
    }
    const snapshot = gridRef.current?.getState();
    if (snapshot) gridRef.current?.setState({ ...snapshot, filters: { columns: {}, advanced: { id: 'root', combinator: 'and', rules: [] } }, search: searchTextReadOnly ? snapshot.search : '', page: 0 });
    setPanel(null);
  };
  const filterPanelId = useId();
  const sortingPanelId = useId();
  const [sortColumn, setSortColumn] = useState(columns.find(col => col.sortable !== false)?.id ?? '');
  const [direction, setDirection] = useState<BsEnterpriseSortDirection>('asc');
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedIds = state?.selectedRowIds ?? [];
  const sorts = state?.sort ?? [];
  const filterModel = state?.filters;
  const columnFilters = Object.entries(filterModel?.columns ?? {});
  const { advancedCount, count } = getAppliedGridFilters(filterModel, appliedGridSearch);
  const filterCount = count + Number(Boolean(state?.search && !searchTextReadOnly && !appliedGridSearch));
  const opensFilterSummary = variant === 'page' && filterActionMode === 'summary';
  const availableSortColumns = columns.filter(col => col.sortable !== false);
  useEffect(() => {
    if (!columns.some(column => column.id === sortColumn && column.sortable !== false))
      setSortColumn(columns.find(column => column.sortable !== false)?.id ?? '');
  }, [columns, sortColumn]);

  useEffect(() => {
    if (!panel) return;
    const onPointer = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setPanel(null);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setPanel(null); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [panel]);

  const clearColumnCondition = (id: string) => {
    const filter = gridRef.current?.getColumnFilter(id);
    gridRef.current?.setColumnFilter(id, filter?.selectedValues ? { selectedValues: filter.selectedValues } : undefined);
  };
  const clearColumnValues = (id: string) => {
    const filter = gridRef.current?.getColumnFilter(id);
    gridRef.current?.setColumnFilter(id, filter?.rule ? { rule: filter.rule } : undefined);
  };
  const clearAdvanced = () => {
    if (!filterModel) return;
    gridRef.current?.setFilterModel({ ...filterModel, advanced: { id: 'root', combinator: 'and', rules: [] } });
  };
  const removeAdvancedRule = (id: string) => {
    if (!filterModel) return;
    gridRef.current?.setFilterModel({ ...filterModel, advanced: withoutAdvancedRule(filterModel.advanced, id) });
  };
  const updateSort = () => {
    if (!sortColumn) return;
    gridRef.current?.setSortModel([...sorts.filter(rule => rule.columnId !== sortColumn), { columnId: sortColumn, direction }]);
  };
  const removeSort = (id: string) => gridRef.current?.setSortModel(sorts.filter(rule => rule.columnId !== id));
  const togglePanel = (next: Exclude<Panel, null>) => setPanel(previous => previous === next ? null : next);
  // Grid command registry. The existing BsActionMenu consumes labels and the
  // page's icon toolbar consumes the quick subset of this SAME list.
  let gridActions: BsToolbarAction[] = [
    bsStandardAction(ActionId.Add, {
      title: `Add ${recordLabel}`,
      ariaLabel: `Add ${recordLabel}`,
      className: 'page-grid-button-primary',
      onClick: onAdd,
    }),
    bsStandardAction(ActionId.Edit, {
      title: selectedIds.length !== 1 ? 'Select exactly one record to edit' : 'Edit selected record',
      ariaLabel: `Edit selected ${recordLabel} record`,
      className: 'page-grid-button-edit',
      disabled: selectedIds.length !== 1,
      onClick: () => { if (selectedIds.length === 1) onEdit(selectedIds[0]); },
    }),
    bsStandardAction(ActionId.Delete, {
      label: `Delete selected${selectedIds.length > 1 ? ` (${selectedIds.length})` : ''}`,
      title: selectedIds.length ? `Delete ${selectedIds.length} selected record(s)` : 'Select a record to delete',
      ariaLabel: `Delete selected ${title} records`,
      className: 'page-grid-button-danger',
      disabled: !selectedIds.length,
      danger: true,
      onClick: () => { if (selectedIds.length) onDelete([...selectedIds]); },
    }),
    bsStandardAction(ActionId.Filter, {
      icon: opensFilterSummary ? BS_GRID_FILTER_ICONS.summary : BS_GRID_FILTER_ICONS.clear,
      label: `${opensFilterSummary ? uiText('AppliedGridFilters', 'Applied filters') : uiText('ClearFilters', 'Clear filters')}${filterCount ? ` (${filterCount})` : ''}`,
      title: opensFilterSummary ? uiText('ToolbarViewAppliedFilters', 'View applied filters') : filterCount ? uiText('ToolbarClearAppliedFilters', 'Clear all {{count}} applied filter(s)', { count: filterCount }) : uiText('ToolbarNoFiltersApplied', 'No filters applied (use column menus to filter)'),
      ariaLabel: opensFilterSummary ? `${uiText('AppliedGridFilters', 'Applied filters')}: ${title}${filterCount ? ` (${filterCount})` : ''}` : `${uiText('ClearFilters', 'Clear filters')}: ${title}`,
      className: `page-grid-button-filter ${filterCount ? 'page-grid-button-active grid-filter-applied' : ''}`,
      disabled: !opensFilterSummary && (!filterCount || clearing),
      expanded: opensFilterSummary ? panel === 'filters' : undefined,
      controls: opensFilterSummary ? filterPanelId : undefined,
      onClick: opensFilterSummary ? () => togglePanel('filters') : clearAllGridFilters,
    }),
    bsStandardAction(ActionId.Sort, {
      label: `${uiText('Sorting', 'Sorting')}${sorts.length ? ` (${sorts.length})` : ''}`,
      title: `${uiText('Sorting', 'Sorting')}${sorts.length ? ` (${sorts.length})` : ''}`,
      ariaLabel: `${uiText('Sorting', 'Sorting')}: ${title}${sorts.length ? ` (${sorts.length})` : ''}`,
      className: `page-grid-button-sort ${panel === 'sorting' || sorts.length ? 'page-grid-button-active' : ''}`,
      onClick: () => togglePanel('sorting'),
    }),
    bsStandardAction(ActionId.ChooseColumns, {
      title: uiText('ChooseAndArrangeColumns', 'Choose and arrange columns'),
      ariaLabel: uiText('ChooseGridColumns', 'Choose Grid Columns'),
      className: 'page-grid-button-columns',
      onClick: openColumnChooser,
    }),
    bsStandardAction(ActionId.Settings, {
      title: `${uiText('GridSettings', 'Grid settings')}: ${title}`,
      ariaLabel: `${uiText('GridSettings', 'Grid settings')}: ${title}`,
      className: 'page-grid-button-settings',
      onClick: openSettings,
    }),
    bsStandardAction(ActionId.ExportCsv, {
      ...(onDownloadExport ? { quickOrder: 7 } : {}),
      onClick: () => {
        if (onDownloadExport) { onDownloadExport('csv'); return; }
        if (onExport) { onExport(); return; }
        const grid = gridRef.current;
        if (grid) grid.exportData('csv', grid.getSelectedRowIds().length > 0);
      },
    }),
    ...(onDownloadExport ? [
      bsStandardAction(ActionId.ExportXlsx, { disabled: !exportAllowed, onClick: () => onDownloadExport('xlsx') }),
      bsStandardAction(ActionId.ExportPdf, { disabled: !exportAllowed, onClick: () => onDownloadExport('pdf') }),
      bsStandardAction(ActionId.ExportOptions, { disabled: !exportAllowed, onClick: () => onDownloadExport() }),
    ] : []),
    bsStandardAction(ActionId.Print, { onClick: () => window.print() }),
    bsStandardAction(ActionId.Refresh, {
      onClick: () => onRefresh ? onRefresh() : gridRef.current?.refreshConfiguration ? gridRef.current.refreshConfiguration() : gridRef.current?.refresh(),
    }),
  ];

  if (readOnly) {
    gridActions = [
      bsStandardAction(ActionId.Search, {
        ariaLabel: `Search rows in ${title}`,
        expanded: panel === 'filters',
        controls: filterPanelId,
        onClick: () => togglePanel('filters'),
      }),
      ...gridActions
        .filter(action => ![ActionId.Add, ActionId.Edit, ActionId.Delete].includes(action.id as ActionId))
        .map(action => ({
          ...action,
          ...(action.id === ActionId.ExportCsv
            ? { quickOrder: 6 }
            : action.id === ActionId.Refresh
              ? { quickOrder: 7 }
              : {}),
        })),
      bsStandardAction(ActionId.AdvancedFilter, {
        onClick: () => gridRef.current?.openAdvancedFilters(),
      }),
      bsStandardAction(ActionId.ExportJson, {
        disabled: !exportAllowed,
        onClick: () => gridRef.current?.exportData('json'),
      }),
      bsStandardAction(ActionId.ExportXls, {
        disabled: !exportAllowed,
        onClick: () => gridRef.current?.exportData('xls'),
      }),
    ];
  }

  if (variant === 'section' && sectionMutationVisibility) {
    gridActions = gridActions.filter(action => {
      switch (action.id) {
        case ActionId.Add: return sectionMutationVisibility.add !== false;
        case ActionId.Edit: return sectionMutationVisibility.edit !== false;
        case ActionId.Delete: return sectionMutationVisibility.delete !== false;
        default: return true;
      }
    });
  }

  for (const action of gridActions) {
    if ([ActionId.Add, ActionId.Edit, ActionId.Delete].includes(action.id as ActionId) && !editAllowed) {
      action.disabled = true;
    }
    if (action.id === ActionId.ExportCsv && !exportAllowed) action.disabled = true;
  }

  // Apply the allowlist before both the quick buttons and All Menu projection.
  const allowedIds = toolbarActionIds === undefined
    ? undefined : new Set(toolbarActionIds);
  const allowedCapability = (id: ActionId) => {
    if (id === ActionId.AdvancedFilter) return capabilities?.advancedFiltering !== false;
    if (onDownloadExport && downloadExportFormats !== undefined) {
      if (id === ActionId.ExportCsv) return downloadExportFormats.includes('csv');
      if (id === ActionId.ExportXlsx) return downloadExportFormats.includes('xlsx');
      if (id === ActionId.ExportPdf) return downloadExportFormats.includes('pdf');
      if (id === ActionId.ExportOptions) return downloadExportFormats.length > 0;
    }
    if (!capabilities?.exportFormats) return true;
    if (id === ActionId.ExportCsv) return capabilities.exportFormats.includes('csv');
    if (id === ActionId.ExportJson) return capabilities.exportFormats.includes('json');
    if (id === ActionId.ExportXls) return capabilities.exportFormats.includes('xls');
    return true;
  };
  const enabledGridActions = gridActions.filter(action =>
    allowedCapability(action.id as ActionId) && (!allowedIds || allowedIds.has(action.id as ActionId)));
  if (disabled) {
    for (const action of enabledGridActions) { action.disabled = true; action.onClick = () => undefined; }
  }
  const sectionItems = bsActionMenuItems(enabledGridActions);
  const pageQuickActions = bsQuickAccessActions(enabledGridActions);

  // Standard actions keep their numeric IDs, including quick buttons and All Menu.
  // Preserve the section's historical styles, badges and quick-access ordering.
  const sectionActions: BsToolbarAction[] = enabledGridActions.map(action => {
    const id = action.id as ActionId;
    const primaryName = ({
      [ActionId.Add]: 'add',
      [ActionId.Edit]: 'edit',
      [ActionId.Delete]: 'delete',
      [ActionId.Filter]: 'filter',
      [ActionId.Sort]: 'sort',
    } as Partial<Record<ActionId, string>>)[id] ?? 'utility';

    return {
      ...action,
      quickOrder: action.quickOrder ?? SECTION_UTILITY_QUICK_ORDER[id],
      expanded: id === ActionId.Sort ? panel === 'sorting' : undefined,
      controls: id === ActionId.Sort ? sortingPanelId : undefined,
      className: `grid-icon-${primaryName} ${id === ActionId.Filter && filterCount ? 'grid-icon-active grid-filter-applied' : ''}`,
      indicator: id === ActionId.Filter && filterCount > 0
        ? <X className="grid-filter-red-x" size={12}/>
        : id === ActionId.Sort && sorts.length > 0
          ? <span className="grid-icon-count" aria-hidden="true">{sorts.length > 9 ? '9+' : sorts.length}</span>
          : undefined,
    };
  });

  // Existing custom string IDs (e.g. 'edit') can still override numeric built-ins.
  // Their callbacks retain the ORIGINAL string ID; only matching uses the alias.
  // A disallowed built-in cannot be re-enabled through a legacy alias.
  const extraCommands = resolveBsSectionActions(extraSectionActions ?? [], onSectionAction);
  const enabledBuiltInIds = new Set(sectionActions.map(action => action.id));
  const permittedExtras = extraCommands.flatMap(action => {
    const builtInId = typeof action.id === 'string'
      ? LEGACY_SECTION_ACTION_IDS[action.id]
      : undefined;

    if (builtInId === undefined) return [action];
    if (!allowedCapability(builtInId) || (allowedIds && !enabledBuiltInIds.has(builtInId))) return [];
    return [{ ...action, id: builtInId }];
  });
  const extraIds = new Set(permittedExtras.map(action => action.id));
  const combinedSectionActions = permittedExtras.length
    ? [...sectionActions.filter(action => !extraIds.has(action.id)), ...permittedExtras]
    : sectionActions;

  // The page-level All Menu keeps every available command accessible even
  // when responsive quick-access buttons are hidden.
  useLayoutEffect(() => { if (variant === 'page' && menuItemsRef) menuItemsRef.current = sectionItems; });

  return <><div className={`page-grid-toolbar ${variant === 'section' ? 'section-grid-toolbar' : ''}`} ref={containerRef} aria-label={`${title} grid actions`}>
    {variant === 'section' ? <div className="grid-section-title">
      <strong>{title}</strong>
      <div className="grid-actions">
        <BsSectionToolbar
          actions={combinedSectionActions}
          disabled={disabled}
          title={`${title} grid`}
          menuVariant="hamburger"
          sectionGrid
        />

      </div>
    </div> : <div className="page-grid-toolbar-actions">
      {pageQuickActions.map((action, index) => {
        const Icon = action.icon!;
        return <span key={action.id} className="page-grid-action-slot" hidden={visibleQuickActions <= index}>
          {index === 3 && <span className="page-grid-toolbar-separator" aria-hidden="true"/>}
          <button type="button" className={`page-grid-button ${action.className ?? ''}`}
            disabled={action.disabled} title={translate(action.title ? `text.${action.title}` : action.labelKey ?? `text.${action.label}`, action.title ?? action.label)} aria-label={translate(action.ariaLabel ? `text.${action.ariaLabel}` : action.labelKey ?? `text.${action.label}`, action.ariaLabel ?? action.label)}
            aria-expanded={action.id === ActionId.Sort ? panel === 'sorting' : action.expanded}
            aria-controls={action.id === ActionId.Sort ? sortingPanelId : action.controls}
            onClick={action.onClick}>
            <Icon size={19}/>
            {action.id === ActionId.Filter && filterCount > 0 && (opensFilterSummary
              ? <span className="grid-icon-count" aria-hidden="true">{filterCount > 9 ? '9+' : filterCount}</span>
              : <X className="grid-filter-red-x" size={12}/>)}
            {action.id === ActionId.Sort && sorts.length > 0 && <span className="page-grid-count" aria-hidden="true">{sorts.length > 9 ? '9+' : sorts.length}</span>}
          </button>
        </span>;
      })}
    </div>}

    {!disabled && panel === 'filters' && <div className="page-grid-popover" id={filterPanelId} role="region" aria-label={uiText("AppliedGridFilters", "Applied grid filters")}>
      <div className="page-grid-popover-title"><strong>{uiText("Filters", "Filters")}</strong><button onClick={() => setPanel(null)} aria-label={uiText("CloseFilters", "Close filters")}><X size={16}/></button></div>
      {variant === 'page' && !appliedGridSearch && <label className="page-grid-search-label">{uiText("SearchRows", "Search rows")}
        <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="search" placeholder={uiText("SearchAcrossColumns", "Search across columns...")} value={state?.search ?? ''} readOnly={searchTextReadOnly} onChange={event => gridRef.current?.setSearchText(event.target.value)}/>
      </label>}
      <div className="page-grid-rules-heading">{uiText("AppliedFilters", "Applied filters")} <small>{filterCount ? `${filterCount} active` : 'None'}</small></div>
      <div className="page-grid-applied-list">
        {!appliedGridSearch && state?.search && <div className="page-grid-applied-row"><span>Search: <b>{state.search}</b></span>{!searchTextReadOnly && <button aria-label={uiText("ClearGridSearch", "Clear grid search")} onClick={() => gridRef.current?.setSearchText('')}><X size={15}/></button>}</div>}
        {appliedGridSearch && <div className="page-grid-applied-row">
          <span>{appliedGridSearch.criteria
            ? <><b>Advanced:</b> ({describeGroup(appliedGridSearch.criteria, columns)})</>
            : <>Search: <b>{appliedGridSearch.text}</b></>}</span>
          {onClearAppliedFilters && <button type="button" aria-label="Remove applied search condition" disabled={clearing}
            onClick={() => void clearAppliedFilters('search')}><X size={15}/></button>}
        </div>}
        {columnFilters.map(([id, filter]) => <div key={id} className="page-grid-column-filter-group">
          {filter.rule && <div className="page-grid-applied-row"><span><b>{columns.find(col => col.id === id)?.headerName ?? id}:</b> {describeRule(filter.rule, columns)}</span><button aria-label={`Remove condition filter for ${id}`} onClick={() => clearColumnCondition(id)}><X size={15}/></button></div>}
          {filter.selectedValues && <div className="page-grid-applied-row"><span><b>{columns.find(col => col.id === id)?.headerName ?? id} values:</b> {filter.selectedValues.join(', ') || '(none)'}</span><button aria-label={`Remove values filter for ${id}`} onClick={() => clearColumnValues(id)}><X size={15}/></button></div>}
        </div>)}
        {advancedCount > 0 && <div className="page-grid-applied-row"><span><b>Advanced:</b> {filterModel && describeGroup(filterModel.advanced, columns)}</span><button aria-label="Remove advanced filters" onClick={clearAdvanced}><X size={15}/></button></div>}
        {advancedCount > 0 && filterModel && advancedRules(filterModel.advanced).map(rule => <div key={rule.id} className="page-grid-applied-row page-grid-advanced-rule"><span>{describeRule(rule, columns)}</span><button aria-label={`Remove advanced condition ${describeRule(rule, columns)}`} onClick={() => removeAdvancedRule(rule.id)}><X size={15}/></button></div>)}
        {!filterCount && <p className="page-grid-empty">No filters applied. Use a column header menu or Advanced Filters to add conditions.</p>}
      </div>
      <div className="page-grid-popover-footer"><button type="button" onClick={clearAllGridFilters} disabled={!filterCount || clearing}>{uiText("ClearAll", "Clear all")}</button>{variant === 'page' && capabilities?.advancedFiltering !== false && <button type="button" className="page-grid-popover-primary" onClick={() => { setPanel(null); gridRef.current?.openAdvancedFilters(); }}><SlidersHorizontal size={15}/> {uiText("AdvancedFilters", "Advanced filters")}</button>}</div>
    </div>}

    {!disabled && panel === 'sorting' && <div className="page-grid-popover page-grid-popover-sort" id={sortingPanelId} role="region" aria-label="Applied grid sorting">
      <div className="page-grid-popover-title"><strong>{uiText("Sorting", "Sorting")}</strong><button onClick={() => setPanel(null)} aria-label="Close sorting"><X size={16}/></button></div>
      <div className="page-grid-rules-heading">Applied sorting <small>{sorts.length ? `${sorts.length} columns` : 'None'}</small></div>
      <div className="page-grid-applied-list">
        {sorts.map((sort, i) => <div className="page-grid-applied-row" key={sort.columnId}><span><b>{i + 1}.</b> {columns.find(col => col.id === sort.columnId)?.headerName ?? sort.columnId} · {sort.direction === 'asc' ? 'Ascending' : 'Descending'}</span><button aria-label={`Remove sort for ${sort.columnId}`} onClick={() => removeSort(sort.columnId)}><X size={15}/></button></div>)}
        {!sorts.length && <p className="page-grid-empty">No sorting applied.</p>}
      </div>
      <div className="page-grid-sort-editor">
        <label>{uiText("Column", "Column")}<select autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label={uiText("Column", "Column")} value={sortColumn} onChange={event => setSortColumn(event.target.value)}>{availableSortColumns.map(col => <option key={col.id} value={col.id}>{col.headerName}</option>)}</select></label>
        <label>Direction<select autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label="Direction" value={direction} onChange={event => setDirection(event.target.value as BsEnterpriseSortDirection)}><option value="asc">Ascending (A–Z)</option><option value="desc">Descending (Z–A)</option></select></label>
      </div>
      <div className="page-grid-popover-footer"><button type="button" disabled={!sorts.length} onClick={() => gridRef.current?.clearSort()}>Clear sorting</button><button type="button" className="page-grid-popover-primary" disabled={!sortColumn} onClick={updateSort}>{direction === 'asc' ? <ArrowUpAZ size={15}/> : <ArrowDownAZ size={15}/>} Apply sorting</button></div>
    </div>}
  </div>
    {!disabled && settingsState && <BsGridSettingsDialog title={title} current={settingsState} defaultVerticalAlign={defaultVerticalAlign} onClose={() => setSettingsState(null)} onApply={next => gridRef.current?.setState(next)}/>}
    {!disabled && chooserState && <BsStandardColumnChooserDialog title={title} columns={columns} current={chooserState} onClose={()=>setChooserState(null)} onApply={next=>gridRef.current?.setState(next)}/>}
  </>;
}
