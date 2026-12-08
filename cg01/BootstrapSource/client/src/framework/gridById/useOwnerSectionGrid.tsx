import { useCallback, useRef, useState } from 'react';
import { useBsMessages, useBsNotify, useBsOptionalPageContext, type BsGridRecord, type BsSectionGridView } from 'my-bs-controls';
import {
  BsDataGrid, BsGridToolbar,
  type BsEnterpriseColumnConfig, type BsEnterpriseGridApi, type BsEnterpriseGridConfig,
  type BsEnterpriseGridRow, type BsGridByIdContextIds,
} from 'my-bs-controls/enterprise-grid';

import { useAppSelector } from '../state/hooks';
import { useRetainedGridView } from './useRetainedGridView';
import { useGridExport } from '../export/useGridExport';
import { GridExportDialog } from '../export/GridExportDialog';

export function useOwnerSectionGrid<Row extends BsGridRecord>(
  gridId: number, contextIds: BsGridByIdContextIds, title: string, toolbarActionIds: readonly number[] | undefined,
  columnWidthMode?: Exclude<BsEnterpriseGridConfig['columnWidthMode'], 'fixed'>,
  options?: { recordLabel?: string; customChooser?: boolean; resolveValueLabel?: (columnId: string, value: string) => string },
) {
  const t = useBsMessages();
  const notify = useBsNotify();
  const chooser = useRef<() => void>();
  const gridRef = useRef<BsEnterpriseGridApi<BsEnterpriseGridRow>>(null);
  const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
  const page = useBsOptionalPageContext();
  const [state, setState] = useRetainedGridView(gridId, contextIds, true);
  const timeZone = useAppSelector(s => s.preferences.dateTime.timeZone ?? 'UTC');
  const headerLanguage = useAppSelector(s => s.preferences.uiLanguage);
  const gridExport = useGridExport(`${page?.scopeKey ?? 'section'}:${gridId}`, gridId, gridRef, notify,
    toolbarActionIds, contextIds);
  const clearSelection = useCallback(() => gridRef.current?.clearSelection(), []);
  const refresh = () => gridRef.current?.refresh();
  /** Best-effort selection for an explicitly edited row; not the edit identity. */
  const selectRow = useCallback((id: string) => gridRef.current?.setSelectedRowIds([id]), []);
  const renderToolbar = (view: BsSectionGridView<Row>) => (
    <BsGridToolbar variant="section" title={title} recordLabel={options?.recordLabel} gridRef={gridRef} state={state} columns={columns}
      onChooseColumns={options?.customChooser ? () => chooser.current?.() : undefined}
      allowEdit={!view.readOnly} allowExport toolbarActionIds={toolbarActionIds}
      onDownloadExport={gridExport.open} downloadExportFormats={gridExport.formats}
      sectionMutationVisibility={{
        add: view.actionState.add.visible,
        edit: view.actionState.edit.visible,
        delete: view.actionState.delete.visible,
      }}
      onAdd={view.onAdd} onEdit={view.onEdit} onDelete={view.onDelete} />
  );
  const renderGrid = (view: BsSectionGridView<Row>) => (
    <>
    <BsDataGrid mode="gridId" gridId={gridId} contextIds={contextIds} fillViewport={false}
      gridRef={gridRef} gridState={state} onStateChange={setState} onColumnsReady={setColumns}
      columnWidthMode={columnWidthMode} resolveValueLabel={options?.resolveValueLabel}
      enableColumnChooser={options?.customChooser} chooserGridName={title}
      onChooseColumnsReady={open => { chooser.current = open; }}
      config={{ mode:'server-pagination', pageSize:10, density:'compact', showToolbar:false,
        showFooter:true, readOnly:view.readOnly,
        emptyText: t('NoOwnerRecords', 'No records for this owner.') }}
      onOpenRecord={view.actionState.edit.enabled ? view.onEdit : undefined}
      onDelete={view.actionState.delete.enabled ? view.onDelete : undefined}
    />
    {gridExport.popup && <GridExportDialog key={gridExport.popup.pageKey} grid={gridExport.popup.grid}
      format={gridExport.popup.format} timeZone={timeZone} headerLanguage={headerLanguage} onClose={gridExport.close} />}
    </>
  );
  return { renderGrid, renderToolbar, refresh, clearSelection, selectRow, selectedIds: state?.selectedRowIds ?? [] };
}
