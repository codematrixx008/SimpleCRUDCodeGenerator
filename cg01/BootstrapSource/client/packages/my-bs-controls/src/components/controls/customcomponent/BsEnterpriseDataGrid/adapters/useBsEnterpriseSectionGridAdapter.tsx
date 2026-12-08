import './BsEmbeddedGrid.css';
import { useCallback, useRef, useState } from 'react';
import type { BsSectionGridView, BsGridRecord } from 'my-bs-controls';
import { BsBaseDataGrid, type BsEnterpriseGridRow, type BsEnterpriseColumnConfig, type BsEnterpriseGridApi,
  type BsEnterpriseGridState, type BsEnterpriseGridConfig } from 'my-bs-controls/enterprise-grid';
import type { BsEnterpriseCellRenderer } from 'my-bs-controls/enterprise-grid';
import { BsGridToolbar } from 'my-bs-controls/enterprise-grid';
import type { ActionId, BsSectionActionSchema, BsSectionActionHandler } from 'my-bs-controls';

/**
 * A single application-wide bridge from library BsSectionGrid to BsBaseDataGrid.
 * The generic control library never imports the application grid or toolbar.
 */
export interface BsEnterpriseSectionGridAdapterOptions {
  title: string;
  /** Prevent grid state and selection leaking between owner records. */
  scopeKey?: string;
  columns: BsEnterpriseColumnConfig[];
  config?: BsEnterpriseGridConfig;
  gridId?: string;
  renderers?: Record<string, BsEnterpriseCellRenderer<BsEnterpriseGridRow>>;
  actions?: readonly BsSectionActionSchema[];
  onAction?: BsSectionActionHandler;
  allowExport?: boolean;
  /** Optional numeric allowlist; omitted to retain the original section toolbar. */
  toolbarActionIds?: readonly ActionId[];
}

export function useBsEnterpriseSectionGridAdapter<Row extends BsGridRecord>({
  title, scopeKey = title, columns, config, renderers, actions, onAction, allowExport = true,
  toolbarActionIds,
}: BsEnterpriseSectionGridAdapterOptions) {
  const gridRef = useRef<BsEnterpriseGridApi<BsEnterpriseGridRow>>(null);
  const [scopedState, setScopedState] = useState<{key: string; state: BsEnterpriseGridState | null}>({
    key: scopeKey, state: null,
  });
  const state = scopedState.key === scopeKey ? scopedState.state : null;
  const selected = useRef<{key: string; ids: string[]}>({key: scopeKey, ids: []});
  if (selected.current.key !== scopeKey) selected.current = {key: scopeKey, ids: []};
  const clearSelection = useCallback(() => gridRef.current?.clearSelection(), []);
  const renderToolbar = (view: BsSectionGridView<Row>) => (
    <BsGridToolbar variant="section" title={title} gridRef={gridRef} state={state}
      columns={columns} allowEdit={!view.readOnly} allowExport={allowExport}
      onAdd={view.onAdd} onEdit={view.onEdit} onDelete={view.onDelete}
      onExport={view.onExport}
      toolbarActionIds={toolbarActionIds}
      sectionActions={actions} onSectionAction={onAction}/>
  );
  const renderGrid = (view: BsSectionGridView<Row>) => (
    <BsBaseDataGrid<BsEnterpriseGridRow>
      key={scopeKey}
      ref={gridRef}
      rows={view.rows as unknown as BsEnterpriseGridRow[]}
      columns={columns}
      state={state ?? undefined}
      onStateChange={next => {
        setScopedState({key: scopeKey, state: next});
        if (JSON.stringify(selected.current.ids) !== JSON.stringify(next.selectedRowIds)) {
          selected.current = {key: scopeKey, ids: next.selectedRowIds};
          view.onSelectionChange?.(next.selectedRowIds);
        }
      }}
      config={{ ...(config ?? {pageSize: 10, density: 'compact', showToolbar: false,
        showFooter: true, features: {pagination: false}}), readOnly: view.readOnly }}
      onAdd={view.readOnly ? undefined : view.onAdd}
      onEdit={view.readOnly ? undefined : row => view.onEdit(String(row.id))}
      onDelete={view.readOnly ? undefined : view.onDelete}
      onCellValueChange={view.readOnly ? undefined : ({row, column, value}) =>
        view.onInlineEdit(String(row.id), column.field, value)}
      onImport={view.readOnly ? undefined : view.onImport}
      renderers={renderers}
    />
  );
  return { renderGrid, renderToolbar, clearSelection };
}
