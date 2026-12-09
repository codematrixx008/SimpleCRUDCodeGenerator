import { useState } from 'react';
import { ActionId, bsStandardAction, useBsPageActions, useBsPageHeader } from 'my-bs-controls';
import type { BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import { useAppPageGrid } from '../../../framework/pageFramework/grid/useAppPageGrid';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { useUserManagementWriteAccess } from './useUserManagementWriteAccess';
import { USER_IDS } from '../ids';
export function useUserListPage() {
  useBsPageHeader();
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
  const open = (id: string) => void navigateWithinWorkspace(USER_IDS.user, USER_IDS.userDetail, id);
  const grid = useAppPageGrid(columns);
  const canWrite = useUserManagementWriteAccess();
  const selected = grid.gridState?.selectedRowIds ?? [];
  useBsPageActions([
    bsStandardAction(ActionId.Add, {
      disabled: !canWrite,
      onClick: () => void navigateWithinWorkspace(USER_IDS.user, USER_IDS.userDetail, null),
    }),
    bsStandardAction(ActionId.Detail, {
      disabled: selected.length !== 1,
      onClick: () => { if (selected.length === 1) open(selected[0]); },
    }),
  ]);
  return { ...grid, setColumns, open };
}
