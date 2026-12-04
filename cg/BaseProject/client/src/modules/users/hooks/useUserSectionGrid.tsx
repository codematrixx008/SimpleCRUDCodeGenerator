import { useRetainedGridView } from '../../../framework/gridById/useRetainedGridView';
import { useSectionToolbarActionIds } from '../../../framework/pageFramework/toolbar/useSectionToolbarActionIds';
import { filterRegisteredCustomActions } from '../../../framework/pageFramework/toolbar/toolbarVisibility';
import { userSessionToolbarIds, userActivityToolbarIds } from '../config/userToolbarActions';
import { useRef, useState } from 'react';
import {
  BsDataGrid,
  BsGridToolbar,
  type BsEnterpriseColumnConfig,
  type BsEnterpriseGridApi,
  type BsEnterpriseGridRow,
} from 'my-bs-controls/enterprise-grid';
import { ActionId, useBsMessages } from 'my-bs-controls';
import { useUserSecurityAction } from './useUserSecurityAction';
import { LogOut, RefreshCw } from 'lucide-react';
export function useUserSectionGrid(id: number, gridId: number, title: string, sessions: boolean) {
  const effectiveActions = useSectionToolbarActionIds(sessions ? 'user-sessions' : 'user-activity');
  const t = useBsMessages();
  const action = useUserSecurityAction(id);
  const gridRef = useRef<BsEnterpriseGridApi<BsEnterpriseGridRow>>(null);
  const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
  const [state, setState] = useRetainedGridView(gridId, { userId: id });
  const chooser = useRef<() => void>();
  const selected = state?.selectedRowIds ?? [];
  const refresh = () => gridRef.current?.refresh();
  const actions = [
    ...(sessions
      ? [
          {
            id: 'revoke-selected',
            label: t('RevokeSelectedSessions', 'Revoke selected sessions'),
            icon: LogOut,
            disabled: action.busy || !selected.length,
            onClick: async () => {
              if (
                await action.run({ action: 'revoke-selected', sessionIds: selected.map(Number) })
              ) {
                gridRef.current?.clearSelection();
                refresh();
              }
            },
          },
          {
            id: 'revoke-all',
            label: t('RevokeAllSessions', 'Revoke all active sessions'),
            icon: LogOut,
            disabled: action.busy,
            onClick: async () => {
              if (await action.run({ action: 'revoke-all' })) {
                gridRef.current?.clearSelection();
                refresh();
              }
            },
          },
        ]
      : []),
    {
      id: 'refresh-user-section',
      label: t('Refresh', 'Refresh'),
      icon: RefreshCw,
      disabled: action.busy,
      onClick: refresh,
    },
  ];
  const renderToolbar = () => (
    <BsGridToolbar
      variant="section"
      title={title}
      gridRef={gridRef}
      state={state}
      columns={columns}
      readOnly
      allowEdit={false}
      allowExport={false}
      onAdd={() => {}}
      onEdit={() => {}}
      onDelete={() => {}}
      onChooseColumns={() => chooser.current?.()}
      onRefresh={() => gridRef.current?.refreshConfiguration ? gridRef.current.refreshConfiguration() : refresh()}
      toolbarActionIds={effectiveActions?.filter(id => id !== ActionId.Refresh) ?? [ActionId.Filter, ActionId.Sort, ActionId.ChooseColumns, ActionId.Settings]}
      sectionActions={filterRegisteredCustomActions(actions, sessions ? userSessionToolbarIds : userActivityToolbarIds, effectiveActions)}
    />
  );
  const renderGrid = () => (
    <BsDataGrid
      mode="gridId"
      gridId={gridId}
      contextIds={{ userId: id }}
      fillViewport={false}
      gridRef={gridRef}
      gridState={state}
      onStateChange={setState}
      onColumnsReady={setColumns}
      enableColumnChooser
      chooserGridName={title}
      onChooseColumnsReady={(open) => {
        chooser.current = open;
      }}
      config={{
        mode: 'server-pagination',
        pageSize: 10,
        defaultSort: [{ columnId: sessions ? '84903' : '85006', direction: 'desc' }],
        density: 'compact',
        showToolbar: false,
        showFooter: true,
        readOnly: true,
      }}
    />
  );
  return { renderToolbar, renderGrid };
}
