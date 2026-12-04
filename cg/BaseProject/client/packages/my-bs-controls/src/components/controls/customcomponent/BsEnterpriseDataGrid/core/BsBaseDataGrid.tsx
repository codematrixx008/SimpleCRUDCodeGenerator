import { useBsOptionalToast } from '../../../basecontrol/BsToast';
import type { BsToastKind } from '../../../basecontrol/BsToastQueue';
import { BS_INTERNAL_AUTO_COMPLETE } from '../../../basecontrol/BsCommon/BsAutoComplete';
import { BsButtonControl } from '../../../basecontrol/BsButtonControl/BsButtonControl';
import { useBsMessages } from '../../../../../localization/BsMessagesProvider';
import { formatNumericValue, moneyFormat, type NumericValueKind } from '../../../shared/numericFormatting';
import { useBsFormatValue } from '../../../shared/useBsFormatValue';
import { getAppliedGridFilters } from './getAppliedGridFilters';
import {useBsGlobalGridAppearance} from '../settings/bsGridAppearanceDefaults';
import { Fragment, forwardRef, useCallback, useEffect, useLayoutEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type CSSProperties, type ForwardedRef, type Ref, type ReactElement } from 'react';
import { Eye, Columns3, Download, FileInput, Filter, MoreVertical, Plus, Printer, RefreshCw, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { type BsEnterpriseColumnConfig, type BsBaseDataGridProps, type BsEnterpriseGridApi, type BsEnterpriseGridAction, type BsEnterpriseExportFormat, type BsEnterpriseGridRow, type BsEnterpriseGridState, type BsEnterpriseGridFilterModel, defaultFeatures, emptyFilters, bsInitialGridState, bsReadSchemaColumn } from './types';
import { withoutColumn } from '../features/filtering/withoutColumn';
import { useRemoteRows } from '../features/scrolling/useRemoteRows';
import { nearEnd, virtualWindow } from '../features/scrolling/scrolling';
import { anchoredScrollTop, captureViewport, matchingViewport, sameViewport, viewportAnchorIndex, viewportPage, viewportQueryKey } from '../features/scrolling/viewport';
import { sortRows } from '../features/sorting/sorting';
import { formatValue, isNumericType } from './valueTypes';
import { bsMoveGridColumnOrder } from './gridColumnOrder';
import { BS_DEFAULT_COLUMN_WIDTH_MODE, bsResolveVisibleColumnWidths } from './gridColumnWidthLayout';
import { filterRows } from '../features/filtering/filtering';
import { BsEnterpriseAdvancedFilter } from '../features/filtering/BsEnterpriseAdvancedFilter';
import { BsEnterpriseColumnMenu } from '../features/header/BsEnterpriseColumnMenu';
import { BsEnterpriseColumnChooser } from '../features/columns/BsEnterpriseColumnChooser';
import { BsEnterprisePagination } from '../features/pagination/BsEnterprisePagination';
import { remoteBatchSize } from '../features/pagination/remoteBatchSize';
import { BsEnterpriseRowMenu } from '../features/contextMenu/BsEnterpriseRowMenu';
import { BsEnterpriseCellEditor } from '../features/editing/BsEnterpriseCellEditor';
import { exportRows, parseImport } from '../features/importExport/files';
import { BsPageStatus } from '../../../../../page-framework/reliability/BsPageStatus';
import '../themes/variables.css';
import './BsBaseDataGrid.css';
import '../features/header/GridHeader.css';
import '../features/selection/Selection.css';
import '../features/keyboard/Keyboard.css';

type CellRef = { rowId: string; columnId: string };
const EMPTY_ROWS: never[] = [];
const stringify = (value: unknown): string => value == null ? '' : String(value);

function BsBaseDataGridInner<T extends BsEnterpriseGridRow>(props: BsBaseDataGridProps<T>, apiRef: ForwardedRef<BsEnterpriseGridApi<T>>) {
  const uiText = useBsMessages();
  const { columns: suppliedColumns, rows: sourceRows = EMPTY_ROWS as T[], dataSource, onRowsChange, onCellValueChange, onRowClick, onRowDoubleClick, onAdd, onEdit, onDelete, onImport, rowActions = [], renderers, formatters, validators, config = {}, state: controlledState, onStateChange } = props;
  const columns = useMemo(() => suppliedColumns.map(c => 'ColumnName' in c ? bsReadSchemaColumn(c) : c)
    .sort((a,b) => { const x=a.schema?.ColumnOrder, y=b.schema?.ColumnOrder; return x != null && y != null ? x-y : 0; }), [suppliedColumns]);
  const requestedMode = config.mode ?? 'client-pagination';
  const mode = requestedMode === 'paged' ? (dataSource ? 'server-pagination' : 'client-pagination')
    : requestedMode === 'infinite' ? (dataSource ? 'server-infinite' : 'client-infinite') : requestedMode;
  const serverMode = mode.startsWith('server-');
  const features = { ...defaultFeatures, ...config.features, pagination: mode.endsWith('-infinite') ? false : config.features?.pagination ?? true };
  const globalGridAppearance = useBsGlobalGridAppearance();
  const [internalState, setInternalState] = useState<BsEnterpriseGridState>(() => bsInitialGridState(suppliedColumns, config, props.defaultState));
  // A3: one canonical state selectedRowIds. A controlled public selectedRowKeys prop
  // is an alternative state owner, not a second independent selection store.
  if (props.selectedRowKeys !== undefined && controlledState !== undefined) {
    throw new Error('BsBaseDataGrid: provide either selectedRowKeys or controlled state, not both.');
  }
  const state = props.selectedRowKeys === undefined
    ? (controlledState ?? internalState)
    : { ...internalState, selectedRowIds: props.selectedRowKeys.map(String) };
  const stateRef = useRef(state); stateRef.current = state;
  const getKey = useCallback((row: T, index = 0): string => {
    const key = props.getRowKey?.(row, index) ?? row.id;
    if (key === undefined || key === null || key === '') {
      throw new Error('BsBaseDataGrid: every row requires an id or a stable getRowKey.');
    }
    return String(key);
  }, [props.getRowKey]);
  // Convert loaded keys to their original type for SmartOffice public callback.
  const publicKey = useCallback((id: string): string | number => {
    const configured = props.selectedRowKeys?.find(key => String(key) === id);
    if (configured !== undefined) return configured;
    const row = (sourceRows as T[]).find((item, index) => getKey(item, index) === id);
    return row ? getKey(row, (sourceRows as T[]).indexOf(row)) : id;
  }, [props.selectedRowKeys, sourceRows, getKey, props.getRowKey]);
  const apply = useCallback((fn: (current: BsEnterpriseGridState) => BsEnterpriseGridState, meta?: import('./types').BsGridStateChangeMeta) => {
    const previous = stateRef.current;
    const next = fn(previous); stateRef.current = next;
    if (!controlledState) setInternalState(next);
    onStateChange?.(next, meta);
    if (props.selectedRowKeys !== undefined && next.selectedRowIds.join('\u0000') !== previous.selectedRowIds.join('\u0000')) {
      props.onSelectedRowKeysChange?.(next.selectedRowIds.map(publicKey), (sourceRows as T[]).filter((r, i) => next.selectedRowIds.includes(getKey(r, i))));
    }
  }, [controlledState, onStateChange, props.selectedRowKeys, props.onSelectedRowKeysChange, publicKey, getKey, sourceRows]);
  const patch = useCallback((value: Partial<BsEnterpriseGridState>, meta?: import('./types').BsGridStateChangeMeta) => apply(old => ({ ...old, ...value }), meta), [apply]);
  const [localRows, setLocalRows] = useState(sourceRows);
  useEffect(() => setLocalRows(sourceRows), [sourceRows]);
  const [reloadKey, setReloadKey] = useState(0);
  const infiniteMode = mode.endsWith('-infinite') || (serverMode && state.pageSize === 0);
  const batchSize = serverMode
    ? remoteBatchSize(state.pageSize, config.pageSizeOptions)
    : state.pageSize > 0 ? Math.min(250, state.pageSize) : 250;
  // Use the mapped query for identity as custom/lookup criteria may not be in state.filters.
  const identityQuery: import('./types').BsEnterpriseGridQuery = { page: state.page, pageSize: batchSize, sort: state.sort, filters: state.filters, search: state.search };
  let mappedIdentity = identityQuery;
  try { mappedIdentity = props.mapRemoteQuery?.(identityQuery) ?? identityQuery; }
  catch { /* The existing request path reports invalid query mappings as page errors. */ }
  const viewKey = viewportQueryKey(props.viewportScopeKey ?? '', mode + (infiniteMode ? ':all' : ''),
    infiniteMode ? 0 : state.page, state.pageSize, mappedIdentity.sort, mappedIdentity.filters, mappedIdentity.search, mappedIdentity.criteriaAdvanced, batchSize);
  const activeViewportKey = useRef(viewKey);
  const savedViewport = activeViewportKey.current === viewKey ? matchingViewport(state.viewport, viewKey) : undefined;
  const initialLocalLimit = Math.max(state.pageSize || 250, !serverMode && infiniteMode && savedViewport?.anchorRowIndex !== undefined
    ? (viewportPage(savedViewport, batchSize) + 2) * batchSize : 0);
  const [localLimit, setLocalLimit] = useState(initialLocalLimit);
  const mappedDataSource = useMemo(() => {
    if (!dataSource || !props.mapRemoteQuery) return dataSource;
    const map = props.mapRemoteQuery;
    return {
      ...dataSource,
      loadPage: (request: Parameters<typeof dataSource.loadPage>[0]) => {
        const mapped = map(request);
        // A generic request correlation tag is retained for the accepted-page observer.
        request.queryTag = mapped.queryTag;
        return dataSource.loadPage({...request, ...mapped});
      },
      ...(dataSource.loadDistinctValues ? {loadDistinctValues: (request: Parameters<NonNullable<typeof dataSource.loadDistinctValues>>[0]) =>
        dataSource.loadDistinctValues!({...request, ...map({...request, page:0, pageSize:1})})} : {}),
      ...(dataSource.exportRows ? {exportRows: (request: Parameters<NonNullable<typeof dataSource.exportRows>>[0]) =>
        dataSource.exportRows!({...request, ...map({...request, page:0, pageSize:1})})} : {}),
    };
  }, [dataSource, props.mapRemoteQuery]);
  const remote = useRemoteRows({ dataSource: serverMode ? mappedDataSource : undefined, onPageAccepted: props.onPageAccepted, onPageError: props.onPageError, getRowKey: getKey, mode: infiniteMode ? 'infinite' : 'pagination',
    page: state.page, pageSize: batchSize, sort: state.sort, filters: state.filters, search: state.search, reloadKey: reloadKey + (config.refreshKey ?? 0), maxPages: config.maxPages ?? 8, restorePage: viewportPage(savedViewport, batchSize), viewportQueryKey: viewKey });
  const rows = serverMode ? remote.rows : onRowsChange ? sourceRows : localRows;
  const keyOf = (row: T): string => getKey(row, rows.indexOf(row));
  const loading = props.loading || (serverMode && remote.status === 'loading');
  const loadError = props.error ?? (serverMode ? remote.error : null);
  const localQueryKey = JSON.stringify([state.sort, state.filters, state.search, state.pageSize]);
  useEffect(() => { setLocalLimit(initialLocalLimit); }, [viewKey]);
  const writeRows = useCallback((next: T[]) => { if (onRowsChange) onRowsChange(next); else setLocalRows(next); }, [onRowsChange]);
  const [columnMenu, setColumnMenu] = useState<{ id: string; x: number; y: number; trigger: HTMLElement } | null>(null);
  const [distinct, setDistinct] = useState<{columnId:string;values:string[];loading:boolean;error?:string;truncated?:boolean} | null>(null);
  useEffect(() => {
    if (!serverMode || !columnMenu || !mappedDataSource?.loadDistinctValues) { setDistinct(null); return; }
    const id=columnMenu.id, controller=new AbortController();
    setDistinct({columnId:id,values:[],loading:true});
    void mappedDataSource.loadDistinctValues({columnId:id,sort:state.sort,filters:withoutColumn(state.filters,id),search:state.search,signal:controller.signal})
      .then(result=>{if(!controller.signal.aborted)setDistinct({columnId:id,values:result.values,loading:false,truncated:result.truncated});})
      .catch(error=>{if(!controller.signal.aborted)setDistinct({columnId:id,values:[],loading:false,error:String(error)});});
    return ()=>controller.abort();
  },[serverMode,columnMenu?.id,mappedDataSource,state.sort,state.filters,state.search]);
  const [rowMenu, setRowMenu] = useState<{ row: T; x: number; y: number } | null>(null);
  const [showChooser, setShowChooser] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [scrollTop, setScrollTop] = useState(savedViewport?.scrollTop ?? 0);
  const pendingViewport = useRef(savedViewport);
  const viewportSource = useRef(mappedDataSource);
  const viewportReload = useRef(reloadKey + (config.refreshKey ?? 0));
  const restoreAttempts = useRef(0);
  // A new logical query starts at the top. A same-query source/projection or
  // data refresh restores its anchor, not the first batch.
  if (activeViewportKey.current !== viewKey) {
    activeViewportKey.current = viewKey;
    pendingViewport.current = { queryKey: viewKey, scrollTop: 0, scrollLeft: 0 };
    restoreAttempts.current = 0;
  } else if (viewportSource.current !== mappedDataSource || viewportReload.current !== reloadKey + (config.refreshKey ?? 0)) {
    pendingViewport.current = savedViewport ?? pendingViewport.current;
    restoreAttempts.current = 0;
  }
  viewportSource.current = mappedDataSource;
  viewportReload.current = reloadKey + (config.refreshKey ?? 0);
  const [editing, setEditing] = useState<CellRef | null>(null);
  const [focused, setFocused] = useState<CellRef | null>(null);
  const toast = useBsOptionalToast();
  const [popover, setPopover] = useState<{row:T;column:BsEnterpriseColumnConfig;value:unknown}|null>(null);
  const [resolvedOptions, setResolvedOptions] = useState<{columnId:string;rowId:string;options:{value:string|number;label:string}[]}|null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tableWrapRef = useRef<HTMLDivElement>(null);
  const columnWidthMode = config.columnWidthMode ?? BS_DEFAULT_COLUMN_WIDTH_MODE;
  const [tableViewportWidth, setTableViewportWidth] = useState(0);
  // Observe the container, not the table: column stretching must never feed
  // back into its own measurement or be written to persisted column preferences.
  useLayoutEffect(() => {
    if (columnWidthMode === 'fixed') return;
    const viewport = tableWrapRef.current;
    if (!viewport) return;
    const measure = () => setTableViewportWidth(previous => {
      const measured = viewport.clientWidth;
      return previous === measured ? previous : measured;
    });
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(viewport);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [columnWidthMode]);
  const selectedSet = useMemo(() => new Set(state.selectedRowIds), [state.selectedRowIds]);
  const columnsById = useMemo(() => new Map(columns.map(c => [c.id, c])), [columns]);
  const visibleColumns = useMemo(() => state.columnOrder.map(id => columnsById.get(id)).filter((c): c is BsEnterpriseColumnConfig => !!c && state.columns[c.id]?.visible !== false).sort((a, b) => {
    const prio = (id: string) => state.columns[id]?.pinned === 'left' ? 0 : state.columns[id]?.pinned === 'right' ? 2 : 1;
    return prio(a.id) - prio(b.id);
  }), [state.columnOrder, state.columns, columnsById]);
  const filtered = useMemo(() => serverMode ? rows : filterRows(rows, state.filters, state.search, columns), [serverMode, rows, columns, state.filters, state.search]);
  const sorted = useMemo(() => serverMode ? filtered : sortRows(filtered, state.sort, columns), [serverMode, filtered, state.sort, columns]);
  const matchingCount = serverMode ? remote.totalCount ?? 0 : sorted.length;
  const allRows = state.pageSize === 0; // 'All' pagination mode; keep numeric BsEnterpriseGridState contract.
  const maxPage = allRows ? 0 : Math.max(0, Math.ceil(matchingCount / state.pageSize) - 1);
  const actualPage = Math.min(state.page, maxPage);
  const currentRows = infiniteMode ? (serverMode ? sorted : sorted.slice(0, localLimit)) : serverMode ? sorted : features.pagination && !allRows ? sorted.slice(actualPage * state.pageSize, (actualPage + 1) * state.pageSize) : sorted;
  // Fixed-height row windowing is optional. BsEnterprisePagination remains the default for small data.
  // Older saved states had no inheritance flag: preserve nondefault legacy appearance.
  const baseAppearance = {density:config.density??'normal',cellWrap:false,horizontalLines:true,verticalLines:true,verticalAlign:config.cellVerticalAlign??'top'};
  const legacyCustom = state.appearanceMode===undefined && Boolean(state.appearance) && Object.entries(baseAppearance).some(([key,value]) =>
    state.appearance?.[key as keyof typeof baseAppearance] !== value);
  const effectiveAppearance = state.appearanceMode==='custom'||legacyCustom ? {...baseAppearance,...state.appearance} : (globalGridAppearance ?? {...baseAppearance,...state.appearance});
  const density = effectiveAppearance.density;
  const cellWrap = effectiveAppearance.cellWrap;
  const appearanceKey = JSON.stringify([density, cellWrap, config.rowHeight]);
  const lastViewportAppearance = useRef(appearanceKey);
  if (lastViewportAppearance.current !== appearanceKey) {
    lastViewportAppearance.current = appearanceKey;
    if (savedViewport && !pendingViewport.current) pendingViewport.current = savedViewport;
  }
  // Compact cells have 20px of content, no vertical padding, and a 1px border.
  // Match the virtual-scroll row stride to the rendered compact row height.
  const rowHeight = config.rowHeight ?? (density === 'compact' ? 21 : density === 'comfortable' ? 44 : 34);
  const viewHeight = typeof config.height === 'number' ? config.height : Number.parseInt(String(config.height || 350), 10) || 350;
  const virtualized = features.virtualization && !cellWrap && (infiniteMode || currentRows.length > 200) && Boolean(config.height);
  const measuredPages = useRef(new Map<number, number>());
  const measureSignature = JSON.stringify([density,cellWrap,batchSize,state.columns,localQueryKey]);
  const lastMeasureSignature = useRef(measureSignature);
  if(lastMeasureSignature.current!==measureSignature){measuredPages.current.clear();lastMeasureSignature.current=measureSignature;}
  let skippedHeight = 0;
  if(serverMode && infiniteMode) {
    skippedHeight = remote.firstPage * batchSize * rowHeight;
    for (const [page, height] of measuredPages.current) if (page < remote.firstPage) skippedHeight += height - batchSize * rowHeight;
  }
  const virtualRowsWindow = virtualized ? virtualWindow(currentRows.length, Math.max(0, scrollTop - skippedHeight), viewHeight, rowHeight, config.virtualOverscan ?? 8)
    : {start:0,end:currentRows.length,before:0,after:0};
  const renderedRows = currentRows.slice(virtualRowsWindow.start, virtualRowsWindow.end);
  const paddingTop = skippedHeight + virtualRowsWindow.before;
  const paddingBottom = virtualRowsWindow.after;
  const loadNextPage = () => { if (infiniteMode) { if (serverMode) remote.loadNext(); else setLocalLimit(old => Math.min(sorted.length, old + batchSize)); } };
  const rememberViewport = (element: HTMLDivElement) => {
    if (element.clientWidth <= 0 || element.clientHeight <= 0) return;
    const next = captureViewport(element, viewKey);
    // Do not replace a known anchor with a loading placeholder or an empty
    // virtual spacer while the remote window is moving.
    if ((loading && !currentRows.length) || (infiniteMode && currentRows.length && next.anchorRowIndex === undefined)) return;
    if (!sameViewport(stateRef.current.viewport, next)) patch({ viewport: next }, { viewportOnly: true, columnLayoutCommit: false });
  };
  const handleScroll = (element: HTMLDivElement) => {
    if (pendingViewport.current) return;
    setScrollTop(element.scrollTop);
    rememberViewport(element);
    if (!infiniteMode) return;
    const threshold = config.infiniteThresholdPx ?? 180;
    if (serverMode && element.scrollTop < skippedHeight - threshold) remote.jumpToPage(Math.floor(element.scrollTop / Math.max(1,batchSize*rowHeight)));
    else if (serverMode && remote.hasPrevious && element.scrollTop <= skippedHeight + threshold) remote.loadPrevious();
    else if (nearEnd(element.scrollTop, element.clientHeight, element.scrollHeight, threshold)) loadNextPage();
  };
  useLayoutEffect(() => {
    const element = tableWrapRef.current, saved = pendingViewport.current;
    if (!element || element.clientWidth <= 0 || element.clientHeight <= 0 || !saved || loading || (serverMode && remote.status !== 'ready') || (!serverMode && !rows.length && sourceRows.length)) return;
    if (saved.queryKey !== viewKey) { pendingViewport.current = undefined; return; }
    const firstIndex = serverMode ? remote.firstPage * batchSize : !infiniteMode && features.pagination && !allRows ? actualPage * state.pageSize : 0;
    const index = viewportAnchorIndex(saved, currentRows, firstIndex, keyOf);
    const absoluteIndex = firstIndex + index;
    // First render the virtual window containing the anchor; then correct using
    // real DOM geometry, including wrapped rows and a sticky header.
    const estimated = (serverMode && infiniteMode ? skippedHeight : 0) + index * rowHeight - (saved.anchorOffset ?? 0);
    if (saved.anchorRowIndex !== undefined && currentRows.length && virtualized && (index < virtualRowsWindow.start || index >= virtualRowsWindow.end)) {
      if (++restoreAttempts.current <= 3) { setScrollTop(Math.max(0, estimated)); return; }
    }
    const row = element.querySelector<HTMLTableRowElement>(`tbody tr[data-grid-index="${absoluteIndex}"]`);
    const top = saved.anchorRowIndex === undefined ? saved.scrollTop : row
      ? anchoredScrollTop(element, row, saved.anchorOffset ?? 0)
      : estimated;
    // A saved anchor close to the page end may need its next batch for enough
    // scroll extent. Keep the pending anchor until that bounded load is ready.
    if (serverMode && infiniteMode && remote.hasMore && currentRows.length &&
        top > element.scrollHeight - element.clientHeight + 1 && restoreAttempts.current++ < 4) {
      remote.loadNext(); return;
    }
    element.scrollLeft = saved.scrollLeft;
    element.scrollTop = Math.max(0, top);
    setScrollTop(element.scrollTop);
    pendingViewport.current = undefined;
    restoreAttempts.current = 0;
    if (!virtualized || row) rememberViewport(element);
  });
  useLayoutEffect(() => {
    const element=tableWrapRef.current;
    if(!element || !infiniteMode || pendingViewport.current)return;
    if(serverMode && cellWrap){
      const heights=new Map<number,number>();
      for(const row of element.querySelectorAll<HTMLTableRowElement>('tbody tr[data-grid-index]')){
        const page=Math.floor(Number(row.dataset.gridIndex)/batchSize);heights.set(page,(heights.get(page)??0)+row.getBoundingClientRect().height);
      }
      heights.forEach((height,page)=>measuredPages.current.set(page,height));
    }
    if(element.scrollHeight<=element.clientHeight+(config.infiniteThresholdPx??180))loadNextPage();
  },[infiniteMode,serverMode,cellWrap,currentRows.length,remote.status,remote.firstPage,localLimit,viewHeight,batchSize]);
  useLayoutEffect(() => {
    const element = tableWrapRef.current;
    if (element && !pendingViewport.current && !loading && (element.scrollTop > 0 || element.scrollLeft > 0)) rememberViewport(element);
  }, [scrollTop, remote.firstPage, currentRows.length, loading, viewKey, rowHeight, cellWrap]);
  const visibleSelected = currentRows.length > 0 && currentRows.every(r => selectedSet.has(keyOf(r)));
  const selectedVisibleCount = serverMode ? state.selectedRowIds.length : sorted.filter(r => selectedSet.has(keyOf(r))).length;
  const defaultWidths = useMemo(() => Object.fromEntries(columns.map(c => [c.id, c.width ?? 160])), [columns]);
  const widthOf = (c: BsEnterpriseColumnConfig) => state.columns[c.id]?.width ?? defaultWidths[c.id];
  const lastVisibleColumn = visibleColumns.at(-1);
  // Apply automatic fitting to the schema width. An explicit resize still
  // gets the normal stretch-last behavior with its chosen width as the floor.
  const layoutWidthMode = columnWidthMode === 'fit-last' && lastVisibleColumn &&
    widthOf(lastVisibleColumn) !== defaultWidths[lastVisibleColumn.id] ? 'stretch-last' : columnWidthMode;
  const displayWidths = bsResolveVisibleColumnWidths(
    visibleColumns.map(c => ({id:c.id, width:widthOf(c), minWidth:c.minWidth})),
    tableViewportWidth, features.selection ? 36 : 0, layoutWidthMode,
  );
  const displayWidthOf = (c: BsEnterpriseColumnConfig) => displayWidths[c.id] ?? widthOf(c);
  const resolvedTableWidth = visibleColumns.reduce((total, column) => total + displayWidthOf(column), features.selection ? 36 : 0);
  const isStretchedLast = (c: BsEnterpriseColumnConfig) => columnWidthMode !== 'fixed' && visibleColumns.at(-1)?.id === c.id;
  const pinOf = (c: BsEnterpriseColumnConfig) => state.columns[c.id]?.pinned ?? null;
  const leftOffset = new Map<string, number>(), rightOffset = new Map<string, number>();
  let left = features.selection ? 36 : 0, right = 0;
  for (const c of visibleColumns) if (pinOf(c) === 'left') { leftOffset.set(c.id, left); left += displayWidthOf(c); }
  for (const c of [...visibleColumns].reverse()) if (pinOf(c) === 'right') { rightOffset.set(c.id, right); right += displayWidthOf(c); }
  const pinStyle = (c: BsEnterpriseColumnConfig): CSSProperties => pinOf(c) === 'left' ? { left: leftOffset.get(c.id) ?? 0 } : pinOf(c) === 'right' ? { right: rightOffset.get(c.id) ?? 0 } : {};
  const patchColumn = (id: string, value: Partial<BsEnterpriseGridState['columns'][string]>, meta?: import('./types').BsGridStateChangeMeta) => apply(old => {
    const column = columnsById.get(id);
    if (!column || (value.visible !== undefined && column.hideable === false) || (value.width !== undefined && column.resizable === false) || (value.pinned !== undefined && column.pinnable === false)) return old;
    if (value.visible === false && old.columnOrder.filter(key => columnsById.has(key) && old.columns[key]?.visible !== false).length <= 1) return old;
    return { ...old, columns: { ...old.columns, [id]: { ...old.columns[id], width: old.columns[id]?.width ?? defaultWidths[id] ?? 160, visible: old.columns[id]?.visible ?? true, pinned: old.columns[id]?.pinned ?? null, ...value } } };
  }, meta);
  const sortColumn = (id: string, direction: 'asc' | 'desc' | null, multi = false) => apply(old => ({ ...old, sort: direction ? [...(multi ? old.sort.filter(s => s.columnId !== id) : []), { columnId: id, direction }] : old.sort.filter(s => s.columnId !== id), page: 0 }));
  const clickSort = (id: string, multi: boolean) => { const existing = state.sort.find(s => s.columnId === id); sortColumn(id, existing?.direction === 'asc' ? 'desc' : existing?.direction === 'desc' ? null : 'asc', multi); };
  const setColumnFilter = (id: string, filter?: BsEnterpriseGridFilterModel['columns'][string]) => apply(old => { const next = { ...old.filters.columns }; if (filter && (filter.rule || filter.selectedValues)) next[id] = filter; else delete next[id]; return { ...old, filters: { ...old.filters, columns: next }, page: 0 }; });
  const toggleRow = (id: string) => apply(old => ({ ...old, selectedRowIds: old.selectedRowIds.includes(id) ? old.selectedRowIds.filter(v => v !== id) : [...old.selectedRowIds, id] }), { selectionOrigin: 'user' });
  const toggleAll = () => apply(old => { const next = new Set(old.selectedRowIds); if (visibleSelected) currentRows.forEach(r => next.delete(keyOf(r))); else currentRows.forEach(r => next.add(keyOf(r))); return { ...old, selectedRowIds: [...next] }; }, { selectionOrigin: 'user' });
  const moveColumn = (from: string, to: string) => apply(old => {
    if (!features.columnReordering || !columnsById.has(from) || !columnsById.has(to) || columnsById.get(from)?.reorderable === false || columnsById.get(to)?.reorderable === false || from === to) return old;
    const target = old.columnOrder.indexOf(to);
    if (target < 0) return old;
    const order = bsMoveGridColumnOrder(old.columnOrder, from, target);
    return { ...old, columnOrder: order };
  });
  const autoFit = (c: BsEnterpriseColumnConfig) => { const max = Math.max(c.headerName.length, ...rows.slice(0, 500).map(r => stringify(r[c.field]).length)); patchColumn(c.id, { width: Math.min(c.maxWidth ?? 520, Math.max(c.minWidth ?? 80, Math.round(max * 7.3 + 46))) }); };
  const notify = (text: string, kind: BsToastKind = 'error') => { if (props.onOperationFeedback) props.onOperationFeedback(kind, text); else toast?.show(kind, text); };
  const updateCell = (row: T, column: BsEnterpriseColumnConfig, value: unknown) => {
    if (config.readOnly || props.editMode === 'none' || column.readOnly || !column.editable || !features.editing) return;
    const previousValue = row[column.field]; if (value === previousValue) { setEditing(null); return; }
    if (column.required && (value === '' || value == null)) { notify(`${column.headerName} is required`); return; }
    const r = column.validationRules;
    if (r?.minLength != null && stringify(value).length < r.minLength) { notify(`Minimum ${r.minLength} characters required`); return; }
    if (r?.maxLength != null && stringify(value).length > r.maxLength) { notify(`Maximum ${r.maxLength} characters allowed`); return; }
    if (r?.pattern && !new RegExp(r.pattern).test(stringify(value))) { notify('Invalid value format'); return; }
    if (r?.min != null && Number(value) < r.min || r?.max != null && Number(value) > r.max) { notify('Value outside allowed range'); return; }
    const error = column.customValidate?.(value, row) ?? validators?.[column.id]?.(value, row, column); if (error) { notify(error); return; }
    if (!serverMode) writeRows(rows.map(item => keyOf(item) === keyOf(row) ? { ...item, [column.field]: value } : item));
    const result = onCellValueChange?.({ row, column, value, previousValue });
    if (serverMode && result && typeof (result as Promise<unknown>).then === 'function') {
      void Promise.resolve(result).then(ok=>{if(ok!==false)setEditing(null);else notify('Save failed; editor value retained.');}).catch(error=>notify(`Save failed: ${String(error)}`));
    } else setEditing(null);
  };
  useEffect(() => {
    if (!editing || !props.resolveColumnOptions) return;
    const col = columnsById.get(editing.columnId);
    if (!col?.schema || !col.optionProviderKey) return;
    const row = rows.find(row => keyOf(row) === editing.rowId);
    if (!row) return;
    let active = true;
    const params = typeof col.optionParams === 'function' ? col.optionParams(row) : col.optionParams;
    void props.resolveColumnOptions({ providerKey: col.optionProviderKey, column: col.schema, row, params })
      .then(options => { if(active)setResolvedOptions({columnId:col.id,rowId:editing.rowId,options}); })
      .catch(error=>{if(active)notify(`Dropdown options unavailable: ${String(error)}`);});
    return () => {active=false;};
  }, [editing?.rowId,editing?.columnId,props.resolveColumnOptions,rows,columnsById]);
  const { formatTemporal, formatConfig } = useBsFormatValue();
  const cellAlignment = (column: BsEnterpriseColumnConfig) => column.align ?? column.format?.align
    ?? (isNumericType(column.valueKind ?? column.dataType) ? formatConfig.numericAlignment ?? 'right' : 'left');
  const displayValue = (row: T, col: BsEnterpriseColumnConfig) => {
    const value = row[col.field]; if (col.rendererKey && renderers?.[col.rendererKey]) return renderers[col.rendererKey]({ value, row, column: col });
    if (col.customFormat) return col.customFormat(value);
    if (col.formatterKey && formatters?.[col.formatterKey]) return formatters[col.formatterKey](value, row);
    const type = col.dataType;
    const locale = config.locale ?? 'en-US';
    const preferred = type === 'date' || type === 'time' || type === 'datetime'
      ? formatTemporal(type, value, locale, col.format,
          col.valueKind === 'localDateTime' ? 'localDateTime' : 'instant') : undefined;
    const numberKind = col.valueKind ?? type;
    if (value != null && value !== '' && numberKind &&
        ['integer', 'float', 'decimal', 'currency', 'percent'].includes(numberKind) &&
        Number.isFinite(Number(value)))
      return formatNumericValue(Number(value), numberKind as NumericValueKind,
        numberKind === 'currency'
          ? moneyFormat(col.format, formatConfig.temporalFormats?.timeZone, locale)
          : { locale, ...col.format });
    const label = typeof value === 'string' ? col.displayValueLabel?.(value) : undefined;
    return preferred || (label !== value && label) || formatValue(value, type, locale) || String(value);
  };
  const exportFormats = config.exportFormats ?? (['csv', 'json', 'xls'] as const);
  const doExport = (format: BsEnterpriseExportFormat, selectedOnly = false, headerLanguage?: string) => {
    if (!exportFormats.includes(format)) return;
    if (serverMode) {
      if (!mappedDataSource?.exportRows) { notify(uiText('ServerExportUnavailable', 'Server export is unavailable for this data source.'), 'warning'); return; }
      const controller = new AbortController();
      void mappedDataSource.exportRows({sort:state.sort,filters:state.filters,search:state.search,signal:controller.signal,format,headerLanguage,selectedIds:selectedOnly?state.selectedRowIds:undefined,columnIds:visibleColumns.filter(column=>column.exportable!==false).map(column=>column.id)})
        .then(file => { const url = URL.createObjectURL(new Blob([file.content],{type:file.mimeType})); const link = document.createElement('a');link.href=url;link.download=file.fileName;link.click();URL.revokeObjectURL(url); }).catch(error=>notify(`Export failed: ${String(error)}`));
      return;
    }
    exportRows(selectedOnly ? sorted.filter(r => selectedSet.has(keyOf(r))) : sorted, visibleColumns, format, (config.title ?? 'grid').toLowerCase().replace(/[^a-z0-9]+/g, '-'));
  };
  const api = useMemo<BsEnterpriseGridApi<T>>(() => ({
    getGridExportContext: () => {
      if (!props.gridExportSource) return undefined;
      const current = stateRef.current;
      const query = {
        page: current.page, pageSize: current.pageSize || batchSize,
        sort: current.sort, filters: current.filters, search: current.search,
      };
      return structuredClone({ ...props.gridExportSource,
        query: props.mapRemoteQuery?.(query) ?? query, selectedIds: current.selectedRowIds, columnIds: visibleColumns.filter(column => column.exportable !== false).map(column => column.id) });
    },
    getState: () => structuredClone(stateRef.current), setState: next => {
      if (Object.prototype.hasOwnProperty.call(next, 'viewport') && next.viewport === undefined) {
        pendingViewport.current = {queryKey: viewKey, scrollTop: 0, scrollLeft: 0};
        restoreAttempts.current = 0;
        if (serverMode && infiniteMode) remote.jumpToPage(0);
      }
      patch(next);
    }, resetState: () => {
      pendingViewport.current = {queryKey: viewKey, scrollTop: 0, scrollLeft: 0};
      if (serverMode && infiniteMode) remote.jumpToPage(0);
      patch({...bsInitialGridState(columns, config, props.defaultState), page: 0, viewport: undefined});
    },
    getSortModel: () => stateRef.current.sort, setSortModel: sort => patch({ sort, page: 0 }), clearSort: () => patch({ sort: [], page: 0 }),
    getFilterModel: () => stateRef.current.filters, setFilterModel: filters => patch({ filters, page: 0 }), clearFilters: () => patch({ filters: emptyFilters(), page: 0 }),
    getColumnFilter: columnId => stateRef.current.filters.columns[columnId],
    setColumnFilter: (columnId, filter) => setColumnFilter(columnId, filter),
    clearColumnFilter: columnId => setColumnFilter(columnId),
    getSearchText: () => stateRef.current.search, setSearchText: search => patch({ search, page: 0 }),
    getColumnState: () => stateRef.current.columns, setColumnState: columns => patch({ columns }),
    showColumn: id => patchColumn(id, { visible: true }), hideColumn: id => patchColumn(id, { visible: false }),
    setColumnWidth: (id, width) => patchColumn(id, { width }), pinColumn: (id, pinned) => patchColumn(id, { pinned }),
    moveColumn: (id, target) => apply(old => {
      if (!features.columnReordering || !columnsById.has(id) || columnsById.get(id)?.reorderable === false) return old;
      const index = Math.max(0, Math.min(target, old.columnOrder.length - 1));
      if (columnsById.get(old.columnOrder[index])?.reorderable === false) return old;
      return { ...old, columnOrder: bsMoveGridColumnOrder(old.columnOrder, id, index) };
    }),
    getSelectedRowIds: () => stateRef.current.selectedRowIds, setSelectedRowIds: selectedRowIds => patch({ selectedRowIds }), clearSelection: () => patch({ selectedRowIds: [] }),
    getPagination: () => ({ page: stateRef.current.page, pageSize: stateRef.current.pageSize }), setPagination: (page, pageSize) => patch({ page, ...(pageSize !== undefined ? {pageSize} : {}) }),
    getRows: () => rows, getVisibleRows: () => sorted, refreshConfiguration: props.onRefreshConfiguration, refresh: () => { if (serverMode) setReloadKey(old => old + 1); else writeRows([...rows]); },
    loadNextPage, getLoadState: () => ({loading:serverMode && remote.status==='loading',error:serverMode?remote.error:null,hasMore:serverMode?remote.hasMore:currentRows.length<sorted.length,loadedCount:serverMode?rows.length:infiniteMode?currentRows.length:rows.length,totalCount:serverMode?remote.totalCount:sorted.length,firstPage:serverMode?remote.firstPage:0}),
    scrollToRow: id => { const index = sorted.findIndex(r => keyOf(r) === id); if(index < 0)return; const page=features.pagination ? (stateRef.current.pageSize === 0 ? 0 : Math.floor(index / stateRef.current.pageSize)) : 0; if(features.pagination && !serverMode && page !== stateRef.current.page)patch({page}); if(tableWrapRef.current && !features.pagination)tableWrapRef.current.scrollTop = index*rowHeight; window.requestAnimationFrame(()=>document.getElementById(`edg-row-${instanceId.current}-${id}`)?.scrollIntoView({block:'nearest'})); },
    scrollToColumn: id => document.getElementById(`edg-head-${instanceId.current}-${id}`)?.scrollIntoView({ inline: 'nearest', block: 'nearest' }),
    focusCell: (rowId, columnId) => { setFocused({ rowId, columnId }); window.requestAnimationFrame(() => document.getElementById(`edg-cell-${instanceId.current}-${rowId}-${columnId}`)?.focus()); },
    startEdit: (rowId, columnId) => { const column=columnsById.get(columnId);if(!config.readOnly&&features.editing&&column?.editable&&!column.readOnly)setEditing({ rowId, columnId }); }, cancelEdit: () => setEditing(null),
    openAdvancedFilters: () => { if (features.advancedFiltering) setShowAdvanced(true); }, openColumnChooser: () => setShowChooser(true), exportData: doExport
  // Stable public ref object is rebuilt on updates; methods act on the latest state.
  }), [patch, patchColumn, apply, columns, config, props.defaultState, props.gridExportSource, props.onRefreshConfiguration, props.mapRemoteQuery, batchSize, rows, sorted, visibleColumns, selectedSet, writeRows, setColumnFilter, rowHeight, serverMode, dataSource, remote.status, remote.error, remote.hasMore, remote.totalCount, remote.firstPage, remote.loadNext, remote.loadPrevious, remote.jumpToPage, currentRows.length, localLimit, viewKey, infiniteMode]);
  useImperativeHandle(apiRef, () => api, [api]);
  const instanceId = useRef(Math.random().toString(36).slice(2));
  const previewPointerType=useRef<string|null>(null);
  const visibleCandidateRef=useRef(props.onRecordPreviewVisibleCandidates);visibleCandidateRef.current=props.onRecordPreviewVisibleCandidates;
  const previewViewKey=props.onRecordPreviewVisibleCandidates ? JSON.stringify([actualPage,state.pageSize,state.search,state.sort,state.filters,visibleColumns.map(column=>column.id),virtualRowsWindow.start,virtualRowsWindow.end,renderedRows.map(keyOf)]) : '';
  useEffect(()=>{
    if(!visibleCandidateRef.current)return;
    const column=visibleColumns.find(item=>item.preview?.prefetch?.mode==='visible-limited');
    if(!column?.preview)return;
    const viewport=tableWrapRef.current?.getBoundingClientRect();
    const requests:import('../../BsRecordPreview/types').BsRecordPreviewRequest<T>[]=[];
    for(const row of renderedRows){
      const cell=document.getElementById(`edg-cell-${instanceId.current}-${keyOf(row)}-${column.id}`);
      const anchor=cell?.querySelector<HTMLElement>('.edg-preview-button, .edg-preview-trigger');
      if(!anchor)continue;
      const rect=anchor.getBoundingClientRect();
      if(!rect.width||!rect.height||!viewport||rect.bottom<viewport.top||rect.top>viewport.bottom||rect.right<viewport.left||rect.left>viewport.right)continue;
      requests.push({row,rowId:keyOf(row),columnId:column.id,previewKey:column.preview.key,value:row[column.field],anchorEl:anchor});
      if(requests.length>=5)break;
    }
    visibleCandidateRef.current({viewKey:previewViewKey,requests});
    // One per visible window/query change, never per cell/observer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[previewViewKey]);
  const onKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // Grid keyboard shortcuts belong to the focused data cell, never to a menu or toolbar.
    if (!features.keyboard || !focused || editing || event.defaultPrevented || !(event.target instanceof HTMLElement) || !event.target.matches('.edg-table tbody td[tabindex]') || event.target.closest('.edg-root') !== event.currentTarget) return;
    const rowIndex = currentRows.findIndex(r => keyOf(r) === focused.rowId);
    const colIndex = visibleColumns.findIndex(c => c.id === focused.columnId);
    const go = (ri: number, ci: number) => {const row = currentRows[Math.max(0, Math.min(currentRows.length-1,ri))], col=visibleColumns[Math.max(0,Math.min(visibleColumns.length-1,ci))];if(row&&col){setFocused({rowId:keyOf(row),columnId:col.id});window.requestAnimationFrame(()=>document.getElementById(`edg-cell-${instanceId.current}-${keyOf(row)}-${col.id}`)?.focus());}};
    if (event.key==='ArrowDown'){event.preventDefault();go(rowIndex+1,colIndex);}else if(event.key==='ArrowUp'){event.preventDefault();go(rowIndex-1,colIndex);}else if(event.key==='ArrowLeft'){event.preventDefault();go(rowIndex,colIndex-1);}else if(event.key==='ArrowRight'||event.key==='Tab'){event.preventDefault();go(rowIndex,colIndex+(event.shiftKey?-1:1));}
    else if(event.key==='Enter'){event.preventDefault();if(features.editing&&!config.readOnly&&props.editMode!=='none'&&props.editMode!=='external'&&columnsById.get(focused.columnId)?.editable) setEditing(focused);else if(onEdit){const row=currentRows[rowIndex];if(row)onEdit(row);}}
    else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='c'){const row=currentRows[rowIndex],col=columnsById.get(focused.columnId);if(row&&col){event.preventDefault();void navigator.clipboard?.writeText(stringify(row[col.field])).then(()=>notify(uiText('CellCopied', 'Cell copied'), 'info')).catch(()=>notify('Clipboard unavailable'));}}
    else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='v'){const row=currentRows[rowIndex],col=columnsById.get(focused.columnId);if(row&&col&&col.editable&&features.editing){event.preventDefault();void navigator.clipboard?.readText().then(text=>updateCell(row,col,text)).catch(()=>notify('Clipboard unavailable'));}}
    else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='a'&&features.selection){event.preventDefault();patch({selectedRowIds:[...new Set([...state.selectedRowIds,...sorted.map(keyOf)])]}, {selectionOrigin:'user'});}
  };
  const showHeaderMenu = (e: ReactMouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget instanceof HTMLElement ? e.currentTarget : null;
    const trigger = target?.querySelector<HTMLElement>('.edg-head-menu-button') ?? target;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const keyboardActivation = e.detail === 0 && e.clientX === 0 && e.clientY === 0;
    setRowMenu(null);
    setColumnMenu({ id, x: keyboardActivation ? rect.left : e.clientX, y: keyboardActivation ? rect.bottom : e.clientY, trigger });
  };
  const closeHeaderMenu = () => {
    const trigger = columnMenu?.trigger;
    setColumnMenu(null);
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  };
  const contextRow = (e: ReactMouseEvent, row:T) => { if(!features.rowContextMenu)return;e.preventDefault();setColumnMenu(null);setRowMenu({row,x:e.clientX,y:e.clientY});};
  const beginResize = (e: ReactPointerEvent<HTMLSpanElement>, c: BsEnterpriseColumnConfig) => { if(!features.columnResizing||c.resizable===false)return;e.preventDefault();e.stopPropagation();const start=e.clientX,initial=displayWidthOf(c);const move=(ev:PointerEvent)=>patchColumn(c.id,{width:Math.max(c.minWidth??60,Math.min(isStretchedLast(c)?Number.POSITIVE_INFINITY:(c.maxWidth??1200),initial+ev.clientX-start))},{columnLayoutCommit:false});const stop=()=>{apply(old=>old,{columnLayoutCommit:true});document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',stop);document.removeEventListener('pointercancel',stop);};document.addEventListener('pointermove',move);document.addEventListener('pointerup',stop);document.addEventListener('pointercancel',stop);};
  // B: row menus are resolved per row without duplicating the existing Gc menu engine.
  const rowMenuActions = (row: T): BsEnterpriseGridAction<T>[] => {
    const key = keyOf(row), rowIndex = rows.indexOf(row);
    const custom = props.getRowContextMenuItems?.(row, rowIndex, keyOf(row),
      { isSelected: selectedSet.has(key) }) ?? props.rowContextMenuItems ?? [];
    const actions = custom.filter(item => !(typeof item.hidden === 'function' ? item.hidden(row) : item.hidden));
    const flatten = (items: typeof actions): BsEnterpriseGridAction<T>[] => items.flatMap(item => item.divider ? [] : [
      { id: item.id, label: item.label, danger: item.danger,
        disabled: () => typeof item.disabled === 'function' ? item.disabled(row) : Boolean(item.disabled),
        onClick: () => props.onRowContextAction?.({ actionId: item.id, row, rowIndex, key: keyOf(row) }) },
      ...flatten(item.children ?? []),
    ]);
    return [ ...(onEdit ? [{ id:'edit', label:'Edit record', onClick:onEdit }] : []),
      {id:'copy',label:'Copy record JSON',onClick:(r:T)=>void navigator.clipboard?.writeText(JSON.stringify(r,null,2)).catch(()=>notify('Clipboard unavailable'))},
      ...rowActions, ...flatten(actions),
      ...(onDelete ? [{ id:'delete', label:'Delete record', danger:true, onClick:(r:T)=>{if(window.confirm('Delete this record?')) void Promise.resolve(onDelete([keyOf(r)])).catch(err=>notify(String(err)));} }] : []) ];
  };
  const appliedFilters = useMemo(() => getAppliedGridFilters(state.filters, props.appliedGridSearch), [state.filters, props.appliedGridSearch]);
  const hasActiveCriteria = Boolean(state.search.trim() || appliedFilters.count || props.appliedGridSearch);
  const clearActiveFilters = () => {
    if (props.appliedGridSearch && props.onClearAppliedFilters) void props.onClearAppliedFilters('all');
    else patch({filters:emptyFilters(),search:'',page:0});
  };
  const selectionStyle = { width:36,minWidth:36,maxWidth:36,left:0 };
  const columnMenuColumn = columnMenu ? columnsById.get(columnMenu.id) : undefined;
  const importFile = async (file?: File) => { if(!file)return;try{const imported = await parseImport(file);onImport?.(imported);notify(uiText('RecordsParsed', 'Parsed {{count}} records', { count: imported.length }), 'info');}catch(e){notify(e instanceof Error?e.message:'Could not import file');} if(fileRef.current)fileRef.current.value='';};
  return <div className={`edg-root ${props.className ?? ''}`} aria-busy={Boolean(loading)} data-density={density} data-column-width-mode={columnWidthMode} data-cell-wrap={cellWrap} data-cell-vertical-align={effectiveAppearance.verticalAlign ?? config.cellVerticalAlign ?? 'top'} data-horizontal-lines={effectiveAppearance.horizontalLines !== false} data-vertical-lines={effectiveAppearance.verticalLines !== false} style={{height:config.height ?? 'auto',minHeight:config.height ? 135 : 0}} onKeyDown={onKey}>
    {config.showToolbar!==false && <div className="edg-toolbar">
      {config.title && <strong>{config.title}</strong>}
      {features.filtering && <><Search size={14}/><input autoComplete={BS_INTERNAL_AUTO_COMPLETE} className="edg-search" aria-label="Search grid" placeholder={config.searchPlaceholder??'Search all columns...'} value={state.search} onChange={e=>patch({search:e.target.value,page:0})}/>{state.search && <button aria-label="Clear search" onClick={()=>patch({search:'',page:0})}><X size={14}/></button>}</>}
      {features.advancedFiltering && <button title="Advanced filter builder" onClick={()=>setShowAdvanced(true)}><SlidersHorizontal size={14}/> Advanced</button>}
      {features.filtering && appliedFilters.count > 0 && <button onClick={props.appliedGridSearch ? clearActiveFilters : ()=>patch({filters:emptyFilters(),page:0})}><Filter size={14}/> {uiText("ClearFilters", "Clear filters")}</button>}
      <span className="edg-grow"/>
      {features.columnChooser && <div className="edg-tool-anchor"><button onClick={()=>setShowChooser(!showChooser)}><Columns3 size={14}/> {uiText("Columns", "Columns")}</button>{showChooser && <BsEnterpriseColumnChooser columns={columns} state={state.columns} onChange={(id,visible)=>patchColumn(id,{visible})} onClose={()=>setShowChooser(false)}/>}</div>}
      {features.importing && onImport && <><input className="edg-import-input" ref={fileRef} type="file" accept=".csv,.json" onChange={e=>void importFile(e.target.files?.[0])}/><button title="Import CSV/JSON" onClick={()=>fileRef.current?.click()}><FileInput size={14}/> Import</button></>}
      {features.exporting && <div className="edg-tool-anchor"><button onClick={()=>setShowExport(!showExport)}><Download size={14}/> Export</button>{showExport && <div className="edg-column-chooser" role="menu"><strong>Export data</strong>{exportFormats.map(f=><div key={f}><button onClick={()=>{doExport(f);setShowExport(false);}}>Export {f.toUpperCase()}</button>{state.selectedRowIds.length>0&&<button onClick={()=>{doExport(f,true);setShowExport(false);}}>Selected {f.toUpperCase()}</button>}</div>)}</div>}</div>}
      {features.printing && <button onClick={()=>window.print()} title="Use browser print or Save as PDF"><Printer size={14}/></button>}
      <button aria-label="Refresh grid" title="Refresh data" onClick={()=>api.refreshConfiguration ? api.refreshConfiguration() : api.refresh()}><RefreshCw size={14}/></button>
      {onDelete && state.selectedRowIds.length>0&&<button onClick={()=>{if(window.confirm(`Delete ${state.selectedRowIds.length} selected records?`)){void Promise.resolve(onDelete([...state.selectedRowIds])).then(ok=>{if(ok!==false)patch({selectedRowIds:[]});}).catch(err=>notify(`Delete failed: ${String(err)}`));}}}><Trash2 size={14}/> Delete ({state.selectedRowIds.length})</button>}
      {onAdd && <button className="edg-primary" onClick={onAdd}><Plus size={14}/> {config.addLabel??'New'}</button>}
    </div>}
    <div className="edg-grid-body">
    <div className="edg-table-wrap" ref={tableWrapRef} onScroll={e=>handleScroll(e.currentTarget)}>
      <table className="edg-table" role="grid" aria-rowcount={sorted.length} style={columnWidthMode !== 'fixed' && resolvedTableWidth > 0 ? { width: resolvedTableWidth, minWidth: 0 } : columnWidthMode === 'fixed' && config.stretchColumns === false ? { minWidth: 0 } : undefined}>
        <colgroup>{features.selection && <col style={{width:36}}/>}{visibleColumns.map(c=><col key={c.id} style={{width:displayWidthOf(c)}}/>)}</colgroup>
        <thead><tr>
          {features.selection && <th className="edg-select-col edg-pin" style={{...selectionStyle}}><input className="edg-checkbox" type="checkbox" aria-label={uiText("SelectAllVisibleRows", "Select all visible rows")} checked={visibleSelected} disabled={!currentRows.length || Boolean(loading || loadError)} onChange={toggleAll}/></th>}
          {visibleColumns.map(c=> {const sr=state.sort.findIndex(s=>s.columnId===c.id);const dir=sr>=0?state.sort[sr].direction:null;return <th id={`edg-head-${instanceId.current}-${c.id}`} key={c.id} className={`${pinOf(c)?'edg-pin':''} ${c.headerClassName??''}`} style={{width:displayWidthOf(c),minWidth:displayWidthOf(c),maxWidth:isStretchedLast(c)?'none':widthOf(c), ...pinStyle(c)}} draggable={features.columnReordering && c.reorderable!==false} onDragStart={e=>e.dataTransfer.setData('text/edg-col',c.id)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const from=e.dataTransfer.getData('text/edg-col');if(from&&from!==c.id)moveColumn(from,c.id);}} onContextMenu={e=>showHeaderMenu(e,c.id)}>
            <div className="edg-head-inner"><button className="edg-head-sort" style={{justifyContent: (c.headerAlignment ?? c.align) === 'right' ? 'flex-end' : (c.headerAlignment ?? c.align) === 'center' ? 'center' : 'flex-start'}} type="button" title={uiText('grid.sortColumn', 'Sort by {{label}}', {label: c.headerName})} onClick={e=>{if(features.sorting&&c.sortable!==false)clickSort(c.id,e.shiftKey);}}><span>{c.headerName}</span>{dir&&<span className="edg-sort-mark">{dir==='asc'?'▲':'▼'}{state.sort.length>1?sr+1:''}</span>}{appliedFilters.columns.has(c.id) && <Filter size={12} className="edg-head-filtered" role="img" aria-label="Filter applied"/>}</button><button className="edg-head-menu-button" title={uiText('grid.columnMenu', '{{label}} column menu', { label: c.headerName })} aria-label={uiText('grid.columnMenu', '{{label}} column menu', { label: c.headerName })} aria-haspopup="dialog" aria-expanded={columnMenu?.id === c.id} onClick={e=>showHeaderMenu(e,c.id)}><MoreVertical size={15}/></button>{features.columnResizing&&c.resizable!==false&&<span className="edg-resize-handle" onPointerDown={e=>beginResize(e,c)} onDoubleClick={e=>{e.stopPropagation();autoFit(c);}}/>}</div>
          </th>})}
        </tr></thead>
        <tbody>{paddingTop>0&&<tr className="edg-spacer-row"><td colSpan={visibleColumns.length+(features.selection?1:0)} style={{height:paddingTop,padding:0,border:0}}/></tr>}{renderedRows.map((row,rowIndex)=><tr data-grid-row-id={keyOf(row)} data-grid-index={(serverMode ? remote.firstPage * batchSize : !infiniteMode && features.pagination && !allRows ? actualPage * state.pageSize : 0) + virtualRowsWindow.start + rowIndex} key={keyOf(row)} id={`edg-row-${instanceId.current}-${keyOf(row)}`} className={selectedSet.has(keyOf(row))?'edg-row-selected':''} onClick={event=>{if(config.rowClickSelection && features.selection){const id=keyOf(row);if(event.ctrlKey || event.metaKey)toggleRow(id);else if(event.shiftKey){const last=state.selectedRowIds[state.selectedRowIds.length-1];const from=sorted.findIndex(item=>keyOf(item)===last),to=sorted.findIndex(item=>keyOf(item)===id);if(from>=0)patch({selectedRowIds:[...new Set([...state.selectedRowIds,...sorted.slice(Math.min(from,to),Math.max(from,to)+1).map(keyOf)])]}, {selectionOrigin:'user'});else patch({selectedRowIds:[id]}, {selectionOrigin:'user'});}else patch({selectedRowIds:[id]}, {selectionOrigin:'user'});}onRowClick?.(row);}} onDoubleClick={()=>onRowDoubleClick?.(row)} onContextMenu={e=>contextRow(e,row)}>
          {features.selection && <td className="edg-select-col edg-pin" style={{...selectionStyle}}><input className="edg-checkbox" type="checkbox" aria-label={uiText('grid.selection', 'Select row {{row}}', {row: keyOf(row)})} checked={selectedSet.has(keyOf(row))} onClick={e=>e.stopPropagation()} onChange={()=>toggleRow(keyOf(row))}/></td>}
          {visibleColumns.map(c=> { const selected=focused?.rowId===keyOf(row)&&focused?.columnId===c.id;const activeEdit=editing?.rowId===keyOf(row)&&editing?.columnId===c.id;const previewEnabled=!activeEdit && !!c.preview && !!props.onRecordPreviewRequest;const hoverOnly=previewEnabled&&c.preview?.trigger==='name-hover';const previewRequest=(anchorEl:HTMLElement,source:'keyboard'|'name-hover'='name-hover')=>{if(c.preview)props.onRecordPreviewRequest?.({source,row,rowId:keyOf(row),columnId:c.id,previewKey:c.preview.key,value:row[c.field],anchorEl});};const CellContent=previewEnabled?'span':Fragment;return <td key={c.id} id={`edg-cell-${instanceId.current}-${keyOf(row)}-${c.id}`} tabIndex={selected?0:-1} aria-selected={selected} title={stringify(row[c.field])} className={`${pinOf(c)?'edg-pin':''} ${selected?'edg-active-cell':''} ${c.cellClassName??''}`} style={{width:displayWidthOf(c),minWidth:displayWidthOf(c),maxWidth:isStretchedLast(c)?'none':widthOf(c),textAlign:cellAlignment(c),...pinStyle(c)}} onClick={()=>setFocused({rowId:keyOf(row),columnId:c.id})} onDoubleClick={e=>{if(features.editing&&!config.readOnly&&props.editMode!=='none'&&c.editable&&!c.readOnly){e.stopPropagation();if(props.editMode==='external'){onEdit?.(row);}else setEditing({rowId:keyOf(row),columnId:c.id});}}}>
            <CellContent {...(previewEnabled?{className:'edg-preview-cell'}:{})}>
            {activeEdit ? (c.schema?.editor && props.customEditors?.[c.schema.editor]
              ? props.customEditors[c.schema.editor]({column:c,row,value:row[c.field],onSave:v=>updateCell(row,c,v),onCancel:()=>setEditing(null)})
              : <BsEnterpriseCellEditor align={cellAlignment(c)} column={resolvedOptions?.columnId===c.id && resolvedOptions.rowId===keyOf(row) ? {...c,choiceOptions:resolvedOptions.options,choices:resolvedOptions.options.map(x=>String(x.value))} : c} value={row[c.field]} onSave={v=>updateCell(row,c,v)} onCancel={()=>setEditing(null)}/>)
              : c.link && props.onHyperlinkClick
                ? <button type="button" className={`edg-schema-link${hoverOnly?' edg-preview-trigger':''}`} aria-haspopup={hoverOnly?'dialog':undefined} onPointerDown={event=>{previewPointerType.current=event.pointerType;}} onKeyDown={event=>{if(hoverOnly&&event.altKey&&event.key==='Enter'){event.preventDefault();event.stopPropagation();previewRequest(event.currentTarget,'keyboard');}}} onPointerEnter={c.preview && c.preview.trigger !== undefined && c.preview.trigger !== 'icon-click' && props.onRecordPreviewHoverStart ? event=>{if(event.pointerType==='mouse')props.onRecordPreviewHoverStart?.({source:'name-hover',row,rowId:keyOf(row),columnId:c.id,previewKey:c.preview!.key,value:row[c.field],anchorEl:event.currentTarget});} : undefined}
                  onPointerLeave={c.preview && c.preview.trigger !== undefined && c.preview.trigger !== 'icon-click' && props.onRecordPreviewHoverEnd ? ()=>props.onRecordPreviewHoverEnd?.({rowId:keyOf(row),previewKey:c.preview!.key,reason:'leave'}) : undefined} onMouseEnter={event=>{if(c.showPopup){props.onCellHover?.({row,rowIndex,columnKey:c.id,value:row[c.field],anchorEl:event.currentTarget,event:event as unknown as ReactMouseEvent<HTMLTableCellElement>});if(c.schema&&props.renderPopover)setPopover({row,column:c,value:row[c.field]});}}} onClick={event=>{event.stopPropagation();if(hoverOnly&&(previewPointerType.current==='touch'||previewPointerType.current==='pen')){previewPointerType.current=null;previewRequest(event.currentTarget);return;}previewPointerType.current=null;if(c.preview)props.onRecordPreviewHoverEnd?.({rowId:keyOf(row),previewKey:c.preview.key,reason:'navigate'});props.onHyperlinkClick?.({row,rowIndex,columnKey:c.id,value:row[c.field],openTab:c.openTab,event});}}>{displayValue(row,c)}</button>
                : <span className={`edg-cell-display${hoverOnly?' edg-preview-trigger':''}`} role={hoverOnly?'button':undefined} tabIndex={hoverOnly?0:undefined} aria-haspopup={hoverOnly?'dialog':undefined} aria-label={hoverOnly?(c.preview?.label??`Preview ${stringify(row[c.field])||c.headerName}`):undefined} onPointerDown={event=>{previewPointerType.current=event.pointerType;}} onClick={event=>{if(hoverOnly&&(previewPointerType.current==='touch'||previewPointerType.current==='pen')){event.stopPropagation();previewRequest(event.currentTarget);}previewPointerType.current=null;}} onKeyDown={event=>{if(hoverOnly&&(event.key==='Enter'||event.key===' ')){event.preventDefault();event.stopPropagation();previewRequest(event.currentTarget,'keyboard');}}} onPointerEnter={c.preview && c.preview.trigger !== undefined && c.preview.trigger !== 'icon-click' && props.onRecordPreviewHoverStart ? event=>{if(event.pointerType==='mouse')props.onRecordPreviewHoverStart?.({source:'name-hover',row,rowId:keyOf(row),columnId:c.id,previewKey:c.preview!.key,value:row[c.field],anchorEl:event.currentTarget});} : undefined}
                  onPointerLeave={c.preview && c.preview.trigger !== undefined && c.preview.trigger !== 'icon-click' && props.onRecordPreviewHoverEnd ? ()=>props.onRecordPreviewHoverEnd?.({rowId:keyOf(row),previewKey:c.preview!.key,reason:'leave'}) : undefined} onMouseEnter={event=>{if(c.showPopup){ props.onCellHover?.({row,rowIndex,columnKey:c.id,value:row[c.field],anchorEl:event.currentTarget,event:event as unknown as ReactMouseEvent<HTMLTableCellElement>}); if(c.schema && props.renderPopover)setPopover({row,column:c,value:row[c.field]}); }}}>{displayValue(row,c)}</span>}
            {previewEnabled && !hoverOnly && <button type="button" className="edg-preview-button"
              aria-label={c.preview?.label ?? `Preview ${stringify(row[c.field]) || c.headerName}`} aria-haspopup="dialog" aria-expanded="false"
              onPointerEnter={c.preview?.prefetch && c.preview?.prefetch.mode!=='off' && props.onRecordPreviewPrefetchCandidate ? event=>{if(event.pointerType==='mouse')props.onRecordPreviewPrefetchCandidate?.({row,rowId:keyOf(row),columnId:c.id,previewKey:c.preview!.key,value:row[c.field],anchorEl:event.currentTarget});} : undefined}
              onPointerLeave={c.preview?.prefetch && c.preview?.prefetch.mode!=='off' ? props.onRecordPreviewPrefetchCancel : undefined}
              onFocus={c.preview?.prefetch && c.preview?.prefetch.mode!=='off' && props.onRecordPreviewPrefetchCandidate ? event=>props.onRecordPreviewPrefetchCandidate?.({source:'keyboard',row,rowId:keyOf(row),columnId:c.id,previewKey:c.preview!.key,value:row[c.field],anchorEl:event.currentTarget}) : undefined}
              onBlur={c.preview?.prefetch && c.preview?.prefetch.mode!=='off' ? props.onRecordPreviewPrefetchCancel : undefined}
              onPointerDown={event=>event.stopPropagation()} onDoubleClick={event=>event.stopPropagation()}
              onKeyDown={event=>event.stopPropagation()}
              onClick={event=>{event.stopPropagation();props.onRecordPreviewRequest?.({row,rowId:keyOf(row),columnId:c.id,previewKey:c.preview!.key,value:row[c.field],anchorEl:event.currentTarget});}}><Eye size={14} aria-hidden="true"/></button>}
            </CellContent>
          </td>})}
        </tr>)}
        {paddingBottom>0&&<tr className="edg-spacer-row"><td colSpan={visibleColumns.length+(features.selection?1:0)} style={{height:paddingBottom,padding:0,border:0}}/></tr>}
        {!loading && !loadError && !currentRows.length && <tr><td className="edg-empty" colSpan={Math.max(1,visibleColumns.length+(features.selection?1:0))}>
          <BsPageStatus kind="empty">{hasActiveCriteria || props.onClearCustomSearch ? uiText('NoMatchingRecords', 'No matching records.') : config.emptyText}</BsPageStatus>
          {hasActiveCriteria && <button className="edg-empty-button" onClick={clearActiveFilters}>{uiText("ClearFilters", "Clear filters")}</button>}
          {props.onClearCustomSearch && <BsButtonControl variant="secondary" size="sm" onClick={props.onClearCustomSearch}>{uiText('ClearAppliedCustomSearch', 'Clear applied custom search')}</BsButtonControl>}
        </td></tr>}
        </tbody>
      </table>
    </div>
    {(loading || loadError) && <div className="edg-grid-overlay">
      <BsPageStatus
        kind={loadError && !loading ? 'error' : 'loading'}
        onRetry={props.onRetry ?? (serverMode ? remote.retry : undefined)}
        spinnerProps={{size: 28, strokeWidth: 3}}
      >{loadError && !loading ? loadError : 'Loading records…'}</BsPageStatus>
    </div>}
    </div>
    {config.showFooter!==false && <footer className="edg-footer"><span>Showing {currentRows.length} of {matchingCount} matching · {serverMode ? matchingCount : rows.length} total · {selectedVisibleCount} selected {state.selectedRowIds.length>0&&<button onClick={()=>patch({selectedRowIds:[]}, {selectionOrigin:'user'})}>Clear selection</button>}</span>{features.pagination&&<BsEnterprisePagination showEmptyCount={false} count={matchingCount} page={actualPage} pageSize={state.pageSize} sizes={config.pageSizeOptions??[10,25,50,100,250]} onChange={(page,pageSize)=>patch({page,...(pageSize !== undefined ? {pageSize} : {})})}/>}</footer>}
    {config.showToolbar === false && showChooser && <div className="edg-floating-column-chooser"><BsEnterpriseColumnChooser columns={columns} state={state.columns} onChange={(id,visible)=>patchColumn(id,{visible})} onClose={()=>setShowChooser(false)}/></div>}
    {columnMenu&&columnMenuColumn&&<BsEnterpriseColumnMenu key={columnMenu.id} column={columnMenuColumn} canSort={features.sorting&&columnMenuColumn.sortable!==false} canFilter={features.filtering&&columnMenuColumn.filterable!==false} canCondition={features.conditionFiltering!==false} canAdvanced={features.advancedFiltering} canPin={features.columnPinning&&columnMenuColumn.pinnable!==false} canHide={columnMenuColumn.hideable!==false && visibleColumns.length>1} canResize={features.columnResizing&&columnMenuColumn.resizable!==false} position={columnMenu} sortDirection={state.sort.find(item => item.columnId === columnMenu.id)?.direction ?? null} pinned={pinOf(columnMenuColumn)} values={serverMode ? distinct?.columnId===columnMenu.id ? distinct.values : [] : [...new Set(rows.map(r=>stringify(r[columnMenuColumn.field])))].sort((a,b)=>a.localeCompare(b))} valuesLoading={serverMode && distinct?.loading} valuesError={serverMode ? dataSource?.loadDistinctValues ? distinct?.error : 'Global filter values are unavailable.' : undefined} valuesTruncated={serverMode && distinct?.truncated} filter={state.filters.columns[columnMenu.id]} onSort={dir=>sortColumn(columnMenu.id,dir)} onFilter={value=>setColumnFilter(columnMenu.id,value)} onPin={side=>patchColumn(columnMenu.id,{pinned:side})} onHide={()=>patchColumn(columnMenu.id,{visible:false})} onAutoFit={()=>autoFit(columnMenuColumn)} onAdvanced={()=>setShowAdvanced(true)} onClose={closeHeaderMenu}/>}
    {rowMenu&&<BsEnterpriseRowMenu row={rowMenu.row} position={rowMenu} actions={rowMenuActions(rowMenu.row)} onClose={()=>setRowMenu(null)}/>}
    {features.advancedFiltering&&showAdvanced&&<BsEnterpriseAdvancedFilter columns={columns.filter(c=>c.filterable!==false)} value={state.filters.advanced} onApply={advanced=>patch({filters:{...state.filters,advanced},page:0})} onClose={()=>setShowAdvanced(false)}/>}
    {popover?.column.schema && props.renderPopover && <div className="edg-schema-popover" role="dialog" aria-label={popover.column.headerName}><button type="button" onClick={()=>setPopover(null)} aria-label="Close popup">×</button>{props.renderPopover({row:popover.row,column:popover.column.schema,value:popover.value})}</div>}
  </div>;
}
export const BsBaseDataGrid = forwardRef(BsBaseDataGridInner) as <T extends BsEnterpriseGridRow>(props: BsBaseDataGridProps<T> & { ref?: Ref<BsEnterpriseGridApi<T>> }) => ReactElement;
