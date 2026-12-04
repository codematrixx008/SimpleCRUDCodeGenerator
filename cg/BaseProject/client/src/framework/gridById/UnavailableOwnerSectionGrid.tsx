import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { BsSectionGrid, useBsMessages } from 'my-bs-controls';
import {
  BsDataGrid, BsGridToolbar, useBsGridByIdClient,
  type BsEnterpriseColumnConfig, type BsEnterpriseGridApi,
  type BsEnterpriseGridRow, type BsGridChooserMetadata, type GridChooserPreference,
} from 'my-bs-controls/enterprise-grid';
import type { BsSectionShellProps } from 'my-bs-controls';
import { useSectionToolbarActionIds } from '../pageFramework/toolbar/useSectionToolbarActionIds';
import { cachedGridWidths } from './gridQuery.serverPreferences';
import { useAppSelector } from '../state/hooks';
import { unavailableGridColumnIds } from './ownerSectionAvailability';

type SectionActions = ComponentProps<typeof BsGridToolbar>['sectionActions'];
const noAction = () => undefined;
const emptyRows: BsEnterpriseGridRow[] = [];

/** Display the registered GridId structure without mounting its owner-bound data adapter.
 * Metadata and preferences are owner-independent; no query, distinct, export or CRUD
 * port is supplied. The normal saved-owner section is mounted separately by its caller.
 */
export function UnavailableOwnerSectionGrid({
  gridId, sectionId, title, message, appSectionId, defaultOpen = true,
  columnWidthMode, sectionActions, hasDownloadExports = true, collapsible = true, sectionMutationVisibility,
}: Pick<BsSectionShellProps, 'appSectionId'> & {
  gridId: number;
  sectionId: string;
  title: string;
  message: string;
  defaultOpen?: boolean;
  collapsible?: boolean;
  sectionMutationVisibility?: ComponentProps<typeof BsGridToolbar>['sectionMutationVisibility'];
  columnWidthMode?: 'stretch-last' | 'fit-last';
  sectionActions?: SectionActions;
  hasDownloadExports?: boolean;
}) {
  const client = useBsGridByIdClient();
  const t = useBsMessages();
  const accountScope = useAppSelector(state => state.dataContext.scopeKey);
  const toolbarActionIds = useSectionToolbarActionIds(sectionId);
  // Only presentation metadata is loaded; no owner ID is accepted by this component.
  const [metadata, setMetadata] = useState<{ gridId: number; accountScope: string; schema: BsGridChooserMetadata; preference: GridChooserPreference | null }>();
  const [failure, setFailure] = useState(false);
  const gridRef = useRef<BsEnterpriseGridApi<BsEnterpriseGridRow>>(null);
  useEffect(() => {
    const request = new AbortController();
    setMetadata(undefined);
    setFailure(false);
    if (!client.getChooserMetadata) {
      setFailure(true);
      return () => request.abort();
    }
    void Promise.all([
      client.getChooserMetadata(gridId, request.signal),
      client.loadPreferences?.(gridId).catch(() => null) ?? Promise.resolve(null),
    ]).then(([schema, preference]) => {
      if (!request.signal.aborted) setMetadata({ gridId, accountScope, schema, preference });
    }).catch(() => {
      if (!request.signal.aborted) setFailure(true);
    });
    return () => request.abort();
  }, [client, gridId, accountScope]);
  const columns = useMemo<BsEnterpriseColumnConfig[]>(() => {
    if (metadata?.gridId !== gridId || metadata.accountScope !== accountScope) return [];
    const { schema, preference } = metadata;
    const fields = new Map(schema.Tables.flatMap(table => table.Columns)
      .filter(field => field.Selectable && !field.IsRowId).map(field => [field.ColumnId, field]));
    const ids = unavailableGridColumnIds(schema.DefaultVisibleColumnIds, preference?.VisibleColumnIds, new Set(fields.keys()));
    const widths = preference?.Widths ?? cachedGridWidths(gridId);
    return ids.map(id => {
      const field = fields.get(id)!;
      return {
        id: String(id), field: String(id),
        headerName: t(`${gridId}.${id}`, t(`text.${field.ColumnHeader}`, field.ColumnHeader), undefined, 'grid'),
        ...(widths[String(id)] !== undefined ? { width: widths[String(id)] } : {}),
        readOnly: true, sortable: false, filterable: false, editable: false,
        resizable: false, reorderable: false, hideable: false, pinnable: false,
      };
    });
  }, [gridId, accountScope, metadata, t]);
  return (
    <BsSectionGrid<{ id: string }>
      title={title} sectionId={sectionId} appSectionId={appSectionId}
      rows={[]} readOnly collapsible={collapsible} defaultOpen={defaultOpen} keepMounted
      renderToolbar={() => (
        <BsGridToolbar variant="section" title={title} gridRef={gridRef} state={null} columns={columns}
          disabled toolbarActionIds={toolbarActionIds} sectionMutationVisibility={sectionMutationVisibility} allowEdit={false} allowExport={false}
          onAdd={noAction} onEdit={noAction} onDelete={noAction}
          onDownloadExport={hasDownloadExports ? noAction : undefined} sectionActions={sectionActions} />
      )}
      renderGrid={() => (
        <>
          {/* Name the non-inert status without a second visible text node. */}
          <div role="status" aria-label={message}>
            <div aria-disabled="true" ref={node => node?.setAttribute('inert', '')}>
              <BsDataGrid mode="list" key={`${accountScope}:${gridId}:${columns.map(column => column.id).join(',')}`}
                rows={emptyRows} columns={columns} gridRef={gridRef} fillViewport={false}
                config={{ mode: 'client-pagination', pageSize: 10, density: 'compact', showToolbar: false,
                  showFooter: true, readOnly: true, columnWidthMode,
                  features: { sorting: false, filtering: false, conditionFiltering: false,
                    advancedFiltering: false, editing: false, keyboard: false, rowContextMenu: false,
                    columnResizing: false, columnReordering: false, columnPinning: false,
                    columnChooser: false, exporting: false, importing: false, printing: false },
                  emptyText: message }} />
            </div>
          </div>
          {failure && <p role="status">{t('GridMetadataUnavailable', 'Column layout is unavailable.')}</p>}
        </>
      )}
    />
  );
}
