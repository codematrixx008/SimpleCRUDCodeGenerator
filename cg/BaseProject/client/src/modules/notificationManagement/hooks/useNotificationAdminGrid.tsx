import { useRetainedGridView } from '../../../framework/gridById/useRetainedGridView';
import { readOnlySectionToolbarActions } from '../../../framework/pageFramework/toolbar/toolbarDefaults';
import { useSectionToolbarActionIds } from '../../../framework/pageFramework/toolbar/useSectionToolbarActionIds';
import { useNotificationGridLabels } from '../../../app/notifications/notificationLabels';
import { useNotifications } from '../../../app/notifications/NotificationProvider';
import { useEffect, useRef, useState } from 'react';
import { BsDataGrid, BsGridToolbar, type BsEnterpriseColumnConfig, type BsEnterpriseGridApi, type BsEnterpriseGridRow } from 'my-bs-controls/enterprise-grid';

export function useNotificationAdminGrid(notificationId: string, gridId: number, title: string, sectionId: string) {
  const effectiveActions = useSectionToolbarActionIds(sectionId);
  const resolveValueLabel = useNotificationGridLabels();
  const { revision } = useNotifications();
  const gridRef = useRef<BsEnterpriseGridApi<BsEnterpriseGridRow>>(null);
  const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
  const [state, setState] = useRetainedGridView(gridId, { notificationId });
  const chooser = useRef<() => void>();
  const refresh = () => gridRef.current?.refresh();
  useEffect(() => { gridRef.current?.refresh(); }, [revision]);
  const selection = state?.selectedRowIds ?? [];
  const renderToolbar = () => (
    <BsGridToolbar variant="section" title={title} gridRef={gridRef} state={state} columns={columns}
      readOnly allowEdit={false} allowExport={false}
      onAdd={() => {}} onEdit={() => {}} onDelete={() => {}}
      onChooseColumns={() => chooser.current?.()} onRefresh={() => gridRef.current?.refreshConfiguration ? gridRef.current.refreshConfiguration() : refresh()}
      toolbarActionIds={effectiveActions ?? readOnlySectionToolbarActions} />
  );
  const renderGrid = () => (
    <BsDataGrid mode="gridId" gridId={gridId} resolveValueLabel={resolveValueLabel} contextIds={{ notificationId }} fillViewport={false}
      gridRef={gridRef} gridState={state} onStateChange={setState} onColumnsReady={setColumns}
      enableColumnChooser chooserGridName={title} onChooseColumnsReady={open => { chooser.current = open; }}
      config={{ mode: 'server-pagination', pageSize: 25, showToolbar: false, showFooter: true, readOnly: true,
        features: { editing: false, importing: false, exporting: false, printing: false, rowContextMenu: false } }} />
  );
  return { renderToolbar, renderGrid, selection, refresh };
}
