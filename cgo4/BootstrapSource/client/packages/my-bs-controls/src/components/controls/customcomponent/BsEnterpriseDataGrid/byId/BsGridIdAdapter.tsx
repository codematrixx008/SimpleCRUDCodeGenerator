import { useBsOptionalToast } from '../../../basecontrol/BsToast';
import { useBsMessages } from '../../../../../localization/BsMessagesProvider';
import type { BsRecordPreviewConfig } from '../../BsRecordPreview/types';
import { bsDecoratePreviewColumns } from './bsDecoratePreviewColumns';
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {BsListGridAdapter, type BsListGridAdapterProps} from '../adapters/BsListGridAdapter';
import {BsModuleListPage} from '../../../../../page-framework/entity/BsModuleListPage';
import {BsPageStatus} from '../../../../../page-framework/reliability/BsPageStatus';
import './BsGridIdAdapter.css';
import type {
  BsEnterpriseGridPageRequest, BsEnterpriseGridRow,
  BsEnterpriseGridDataSource, BsEnterpriseColumnConfig, BsEnterpriseGridConfig, BsEnterpriseGridState, BsGridStateChangeMeta,
} from '../core/types';
import {
  useBsGridByIdClient, type BsGridByIdSchema, type BsGridByIdContextIds, type BsGridByIdScopeMode,
  type BsGridChooserMetadata, type GridChooserPreference,
} from './BsGridByIdProvider';
import {BsGridColumnChooserDialog} from './BsGridColumnChooserDialog';
import {bsValidateGridColumns} from './bsGridChooserDraft';
import { bsInitialGridState } from '../core/types';
import { bsGridIdColumnPool, bsGridIdInitialLayout, bsAcceptGridIdLayout, bsGridIdPreference, bsGridIdProjection, bsGridIdChooserLayout } from './bsGridIdLayout';
import { BS_DEFAULT_COLUMN_WIDTH_MODE } from '../core/gridColumnWidthLayout';

export type BsGridIdAdapterProps = Omit<
  BsListGridAdapterProps<BsEnterpriseGridRow>, 'columns' | 'dataSource' | 'getRowKey'
> & {
  gridId: string | number;
  /** UI renderers keyed by existing numeric GridId column IDs. */
  rendererByColumnId?: Readonly<Record<string, string>>;
  resolveValueLabel?: (columnId: string, value: string) => string;
  /** Optional exception: use a custom stable record key instead of Schema.RowIdColumnId. */
  getRowKey?: (row: BsEnterpriseGridRow) => string | number;
  /** Default record navigation for Edit, row double-click and schema hyperlinks. */
  onOpenRecord?: (recordId: string, openTab?: string | number) => void;
  previewByColumnId?: Readonly<Record<number, BsRecordPreviewConfig>>;
  /** Existing page context, not a new owner/navigation identity. Optional for unscoped grids. */
  contextIds?: BsGridByIdContextIds;
  /** Explicitly authorized unscoped reporting; never inferred from missing Contact. */
  scopeMode?: BsGridByIdScopeMode;
  onColumnsReady?: (columns: BsEnterpriseColumnConfig[]) => void;
  /** Application-neutral hydration/schema failure notification, including preference errors. */
  onSchemaFailure?: (error:unknown) => void;
  /** Host toolbar can register this callback; never required by the normal Grid. */
  onChooseColumnsReady?: (open:()=>void) => void;
  enableColumnChooser?: boolean;
  /** Optional human-readable chooser subtitle, e.g. "Contact" or "Employee". */
  chooserGridName?: string;
  /** Hide the column selection view for grids that only allow reordering; defaults to true. */
  showSelectColumnsTab?: boolean;
  /** Defaults to stretch-last for GridId grids; pass fixed to preserve legacy widths. */
  columnWidthMode?: BsEnterpriseGridConfig['columnWidthMode'];
};

/** Opt-in metadata binding. Existing BsBaseDataGrid remains GridId-unaware. */
export function BsGridIdAdapter({
  gridId, contextIds, scopeMode, previewByColumnId, onColumnsReady, onChooseColumnsReady, enableColumnChooser = false,
  chooserGridName, resolveValueLabel, rendererByColumnId,
  showSelectColumnsTab = true,
  columnWidthMode = BS_DEFAULT_COLUMN_WIDTH_MODE,
  getRowKey: overrideRowKey,
  onOpenRecord,
  onSchemaFailure,
  onEdit,
  onRowDoubleClick,
  onHyperlinkClick,
  ...props
}: BsGridIdAdapterProps) {
  const client = useBsGridByIdClient();
  const toast = useBsOptionalToast();
  const hostRef = useRef(props);
  hostRef.current = props;
  const clientRef = useRef(client);
  clientRef.current = client;
  const schemaFailureRef = useRef(onSchemaFailure);
  schemaFailureRef.current = onSchemaFailure;
  const contextKey = JSON.stringify(Object.entries(contextIds ?? {}).sort(([a],[b])=>a.localeCompare(b)));
  const stableContextIds = useMemo<BsGridByIdContextIds>(
    () => Object.fromEntries(JSON.parse(contextKey) as [string,string|number][]), [contextKey]);
  const configurationKey = client.configurationKey ?? client;
  const [retryKey, setRetryKey] = useState(0);
  const schemaIdentity = JSON.stringify([gridId, contextKey, scopeMode ?? null, enableColumnChooser, showSelectColumnsTab, retryKey]);
  const [snapshot, setSnapshot] = useState<{ identity: string; provider: typeof configurationKey; schema: BsGridByIdSchema; metadata: BsGridChooserMetadata | null }>();
  const currentSnapshot = snapshot?.identity === schemaIdentity && snapshot.provider === configurationKey ? snapshot : undefined;
  const currentSchema = currentSnapshot?.schema;
  const chooserMetadata = currentSnapshot?.metadata ?? null;
  const [error, setError] = useState<string|null>(null);
  const [preferenceError, setPreferenceError] = useState<string|null>(null);
  const [activeState, setActiveState] = useState<BsEnterpriseGridState>();
  const activeRef = useRef<BsEnterpriseGridState>();
  const [projectionIds, setProjectionIds] = useState<number[]>([]);
  const [chooserOpen, setChooserOpen] = useState(false);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const lastQueued = useRef('');
  const generation = useRef(0);
  const metadataRef = useRef<BsGridChooserMetadata|null>(null);

  // Configuration is a snapshot, not a dependency of normal row/layout changes.
  // New GridId/owner/provider identity is a first load. Retry/Refresh explicitly renew it.
  useEffect(() => {
    const controller = new AbortController();
    const owner = ++generation.current;
    const port = clientRef.current;
    setError(null);
    setPreferenceError(null);
    setChooserOpen(false);
    metadataRef.current = null;
    void (async () => {
      await writes.current;
      if (controller.signal.aborted) return;
      const [pref, metadata] = await Promise.all([
        enableColumnChooser && port.loadPreferences ? port.loadPreferences(gridId) : Promise.resolve(null),
        enableColumnChooser && port.getChooserMetadata ? port.getChooserMetadata(gridId, controller.signal) : Promise.resolve(null),
      ]);
      if (controller.signal.aborted) return;
      const pool = metadata ? bsGridIdColumnPool(metadata, pref, showSelectColumnsTab) : undefined;
      const raw = await port.getSchema(gridId, controller.signal, pool?.schemaIds, stableContextIds, scopeMode);
      if (controller.signal.aborted) return;
      if (metadata && (metadata.SchemaVersion !== raw.schemaVersion || String(metadata.RowIdColumnId) !== raw.rowIdField))
        throw Error('Grid schema changed. Refresh to load matching column metadata.');
      const schema = { ...raw, columns: raw.columns.map(column => column.id === raw.rowIdField
        ? { ...column, visible: false, hideable: false, reorderable: false, pinnable: false, resizable: false, exportable: false }
        : column) };
      const filterIds = metadata?.Tables.flatMap(table => table.Columns.map(column => String(column.ColumnId)));
      const host = hostRef.current;
      const base = host.state ?? host.gridState ?? bsInitialGridState(schema.columns, host.config);
      const initial = bsGridIdInitialLayout(base, schema, filterIds, pool?.selected, pref,
        Boolean(metadata && port.serverManagedDefaults));
      const visible = bsGridIdPreference(initial, schema.rowIdField).VisibleColumnIds;
      if (!visible.length) throw Error('Grid requires at least one visible column');
      activeRef.current = initial;
      setActiveState(initial);
      // Preserve the existing projection for this snapshot; expand only on newly shown columns.
      setProjectionIds([...new Set([...(pool?.selected ?? schema.columns.filter(column => column.id !== schema.rowIdField && column.visible !== false).map(column => Number(column.id))), ...visible])]);
      lastQueued.current = JSON.stringify(bsGridIdPreference(initial, schema.rowIdField));
      metadataRef.current = metadata;
      setSnapshot({ identity: schemaIdentity, provider: configurationKey, schema, metadata });
      host.onStateChange?.(initial);
    })().catch(issue => {
      if (!controller.signal.aborted && owner === generation.current) {
        setError(issue instanceof Error ? issue.message : String(issue));
        schemaFailureRef.current?.(issue);
      }
    });
    return () => { controller.abort(); generation.current++; };
  }, [gridId, contextKey, scopeMode, stableContextIds, enableColumnChooser, showSelectColumnsTab, retryKey, schemaIdentity, configurationKey]);

  const refreshConfiguration = useCallback(() => { setError(null); setRetryKey(value => value + 1); }, []);

  const translate = useBsMessages();
  const displayColumns = useMemo(() => {
    const columns = (currentSchema?.columns ?? []).map(column => ({
      ...column,
      rendererKey: rendererByColumnId?.[column.id] ?? column.rendererKey,
      displayValueLabel: resolveValueLabel ? (value: string) => resolveValueLabel(column.id, value) : column.displayValueLabel,
      headerName: translate(gridId + '.' + column.id,
        translate('text.' + column.headerName, column.headerName), undefined, 'grid'),
    }));
    return bsDecoratePreviewColumns(columns, previewByColumnId);
  }, [currentSchema?.columns, gridId, previewByColumnId, rendererByColumnId, resolveValueLabel, translate]);
  const columnsReadyRef = useRef(onColumnsReady);
  columnsReadyRef.current = onColumnsReady;
  useEffect(() => { if (currentSchema) columnsReadyRef.current?.(displayColumns); }, [currentSchema, displayColumns]);

  // Chooser and header gestures share the same active state and persistence port.
  const openChooser = useCallback(() => {
    if (enableColumnChooser && metadataRef.current) setChooserOpen(true);
  }, [enableColumnChooser]);
  useLayoutEffect(() => {
    onChooseColumnsReady?.(openChooser);
    return () => onChooseColumnsReady?.(() => {});
  }, [onChooseColumnsReady, openChooser]);

  const external = props.state ?? props.gridState;
  const effectiveState = activeState && currentSchema
    ? { ...activeState, ...external, columns: activeState.columns, columnOrder: activeState.columnOrder,
      ...(props.selectedRowKeys !== undefined ? { selectedRowIds: props.selectedRowKeys.map(String) } : {}) }
    : undefined;
  if (effectiveState) activeRef.current = effectiveState;
  const currentPreference = effectiveState && currentSchema
    ? bsGridIdPreference(effectiveState, currentSchema.rowIdField)
    : { VisibleColumnIds: [], Widths: {} };

  const enqueue = (operation: () => Promise<void>): Promise<void> => {
    const pending = writes.current.then(operation);
    writes.current = pending.catch(() => {});
    return pending;
  };
  const commitState = (next: BsEnterpriseGridState, meta?: BsGridStateChangeMeta, persist = true) => {
    if (!currentSchema || !activeRef.current) return;
    const previous = activeRef.current;
    if (meta?.viewportOnly) {
      // Viewport changes have no effect on projection, metadata or preferences.
      const accepted = { ...previous, viewport: next.viewport };
      activeRef.current = accepted;
      setActiveState(accepted);
      props.onStateChange?.(accepted, meta);
      return;
    }
    const previousSignature = JSON.stringify(bsGridIdPreference(previous, currentSchema.rowIdField));
    const accepted = bsAcceptGridIdLayout(previous, next, currentSchema);
    activeRef.current = accepted;
    setActiveState(accepted);
    props.onStateChange?.(accepted, meta);
    if (props.selectedRowKeys !== undefined && accepted.selectedRowIds.join("\0") !== previous.selectedRowIds.join("\0"))
      props.onSelectedRowKeysChange?.(accepted.selectedRowIds.map(id => props.selectedRowKeys?.find(key => String(key) === id) ?? id), []);
    const preference = bsGridIdPreference(accepted, currentSchema.rowIdField);
    setProjectionIds(previous => bsGridIdProjection(previous, preference.VisibleColumnIds));
    const signature = JSON.stringify(preference);
    if (!persist || meta?.columnLayoutCommit === false || (signature === previousSignature && meta?.columnLayoutCommit !== true) || !chooserMetadata || !client.savePreferences || signature === lastQueued.current) return;
    bsValidateGridColumns(chooserMetadata, preference.VisibleColumnIds);
    lastQueued.current = signature;
    const owner = generation.current;
    const port = client;
    void enqueue(() => port.savePreferences!(gridId, preference)).then(() => {
      if (owner === generation.current && lastQueued.current === signature) setPreferenceError(null);
    }).catch(issue => {
      if (owner !== generation.current) return;
      if (lastQueued.current === signature) lastQueued.current = '';
      const message = issue instanceof Error ? issue.message : String(issue);
      if (props.onOperationFeedback) props.onOperationFeedback('error', message);
      else if (toast) toast.show('error', message);
      else setPreferenceError(message);
    });
  };

  const applyColumns = async (next: GridChooserPreference, resetToDefaults: boolean) => {
    if (!currentSchema || !chooserMetadata || !activeRef.current || !client.savePreferences) throw Error('Grid preferences provider is not configured');
    bsValidateGridColumns(chooserMetadata, next.VisibleColumnIds);
    const known = new Set(currentSchema.columns.map(column => Number(column.id)));
    if (next.VisibleColumnIds.some(id => !known.has(id))) throw Error('Column metadata is unavailable. Refresh the grid.');
    const owner = generation.current;
    const reset = resetToDefaults && Boolean(client.resetPreferences);
    await enqueue(() => reset ? client.resetPreferences!(gridId) : client.savePreferences!(gridId, next));
    if (owner !== generation.current || !activeRef.current) return;
    const updated = bsGridIdChooserLayout(activeRef.current, currentSchema, next, reset);
    lastQueued.current = JSON.stringify(bsGridIdPreference(updated, currentSchema.rowIdField));
    commitState(updated, undefined, false);
  };

  // #region 04 - Existing Grid data source, state and rendering
  const source = useMemo<BsEnterpriseGridDataSource<BsEnterpriseGridRow>>(() => ({
    async loadPage(request:BsEnterpriseGridPageRequest) {
      let response = await client.loadPage(gridId, request, projectionIds, stableContextIds, scopeMode, currentSchema?.rowIdField);
      if (currentSchema && response.schemaVersion !== undefined && response.schemaVersion < currentSchema.schemaVersion) {
        // The numeric RTK key deliberately excludes schema version. Retry an older cached page once.
        response = await client.loadPage(gridId, { ...request, refreshToken: 1 }, projectionIds, stableContextIds, scopeMode, currentSchema.rowIdField);
      }
      if (currentSchema && response.schemaVersion !== undefined && response.schemaVersion !== currentSchema.schemaVersion) {
        throw Error('Grid schema changed. Refresh to load updated columns.');
      }
      return response;
    },
    ...(client.loadDistinctValues ? {
      loadDistinctValues:(request:Parameters<NonNullable<BsEnterpriseGridDataSource<BsEnterpriseGridRow>['loadDistinctValues']>>[0]) =>
        client.loadDistinctValues!(gridId, request, projectionIds, stableContextIds, scopeMode),
    } : {}),
    ...(client.exportRows ? {
      exportRows:(request:Parameters<NonNullable<BsEnterpriseGridDataSource<BsEnterpriseGridRow>['exportRows']>>[0]) =>
        client.exportRows!(gridId, request, projectionIds, stableContextIds, scopeMode),
    } : {}),
  }), [client, gridId, projectionIds, currentSchema, contextKey, scopeMode, stableContextIds]);

  // Stage A: the grid cannot display real column headers until metadata arrives.
  // Keep the same List viewport/height, including its reserved footer, instead of
  // replacing the entire grid with a one-line loading/error message.
  if (error || !currentSchema || !effectiveState) {
    return <BsModuleListPage
      className={`${props.containerClassName ?? 'directory-card'} bs-grid-by-id-shell`}
      fillViewport={props.fillViewport ?? true}
      toolbar={props.toolbar}
      renderGrid={height => <div className="bs-grid-by-id-shell__grid" style={height === undefined ? undefined : {height}}>
        <div className="bs-grid-by-id-shell__body">
          <BsPageStatus
            kind={error ? 'error' : 'loading'}
            onRetry={error ? refreshConfiguration : undefined}
            spinnerProps={{size: 32, strokeWidth: 3}}
          >{error ?? 'Loading grid…'}</BsPageStatus>
        </div>
        <div className="bs-grid-by-id-shell__footer" aria-hidden="true" />
      </div>}
    />;
  }
  // The schema supplies record identity by default. An explicit caller override is
  // respected for exceptional grids; Normal Grid identity rules are unchanged.
  const getRowKey = (row: BsEnterpriseGridRow): string => {
    const id = overrideRowKey ? overrideRowKey(row) : row[currentSchema.rowIdField];
    if (id === null || id === undefined || String(id) === '') {
      throw Error('Grid row missing stable record identity');
    }
    return String(id);
  };

  // Existing event-specific handlers take precedence. The common callback is
  // only a convenience for pages that navigate the same way on all three events.
  const openRecord = (row: BsEnterpriseGridRow, openTab?: string | number) => {
    onOpenRecord?.(getRowKey(row), openTab);
  };
  return <>
    {preferenceError && <div role="alert">{preferenceError}</div>}
    <BsListGridAdapter<BsEnterpriseGridRow>
      {...props}
      key={schemaIdentity}
      viewportScopeKey={JSON.stringify([typeof configurationKey === 'string' || typeof configurationKey === 'number' ? configurationKey : '', gridId, props.viewportScopeKey ?? contextKey, scopeMode ?? null])}
      gridState={effectiveState}
      state={effectiveState}
      selectedRowKeys={undefined}
      onSelectedRowKeysChange={undefined}
      onStateChange={commitState}
      onRefreshConfiguration={refreshConfiguration}
      gridExportSource={!scopeMode && currentSchema.exportCapabilities ? {
        gridId: Number(gridId), contextIds: stableContextIds, ...currentSchema.exportCapabilities,
      } : undefined}
      config={{...props.config, columnWidthMode, refreshKey: (props.config?.refreshKey ?? 0) + retryKey}}
      columns={displayColumns}
      dataSource={source}
      getRowKey={getRowKey}
      onEdit={onEdit ?? (onOpenRecord ? row => openRecord(row) : undefined)}
      onRowDoubleClick={onRowDoubleClick ?? (onOpenRecord ? row => openRecord(row) : undefined)}
      onHyperlinkClick={onHyperlinkClick ?? (onOpenRecord
        ? ({ row, openTab }) => openRecord(row, openTab)
        : undefined)}
    />
    {chooserOpen && chooserMetadata && <BsGridColumnChooserDialog
      metadata={chooserMetadata}
      gridName={chooserGridName}
      showSelectColumnsTab={showSelectColumnsTab}
      current={currentPreference}
      availableColumnIds={currentSchema.columns.filter(column => column.id !== currentSchema.rowIdField).map(column => Number(column.id))}
      onClose={() => setChooserOpen(false)}
      onApply={applyColumns}
    />}
  </>;
  // #endregion
}
