import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionId, bsStandardAction, useBsPageActions, useBsPageHeader } from 'my-bs-controls';
import type { BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import { useNotifications } from '../../../app/notifications/NotificationProvider';
import { useAppPageGrid } from '../../../framework/pageFramework/grid/useAppPageGrid';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { NOTIFICATION_MANAGEMENT_IDS as ID } from '../ids';

export function useNotificationManagementListPage() {
  useBsPageHeader();
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  const { revision } = useNotifications();
  const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
  const open = useCallback((id: string) => {
    void navigateWithinWorkspace(ID.parent, ID.detail, id);
  }, [navigateWithinWorkspace]);
  const chooser = useRef<() => void>();
  const registerChooser = useCallback((open: () => void) => { chooser.current = open; }, []);
  const grid = useAppPageGrid(columns, undefined, { chooseColumns: () => chooser.current?.() });
  const { gridRef } = grid;
  useEffect(() => { gridRef.current?.refresh(); }, [revision, gridRef]);
  const selected = grid.gridState?.selectedRowIds ?? [];
  useBsPageActions([
    bsStandardAction(ActionId.Detail, {
      disabled: selected.length !== 1,
      onClick: () => { if (selected.length === 1) open(selected[0]); },
    }),
  ]);
  return { ...grid, setColumns, open, registerChooser };
}
