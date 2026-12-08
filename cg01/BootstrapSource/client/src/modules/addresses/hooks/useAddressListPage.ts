import { failureMessage } from '../../../framework/data/api/apiFailure';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
// #region 01 - Imports
import { useRef, useState } from 'react';
import { useBsMessages, useBsPageHeader } from 'my-bs-controls';
import type { BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import { useAppPageGrid } from '../../../framework/pageFramework/grid/useAppPageGrid';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { ADDRESS_IDS } from '../ids';
import { useDeleteAddressMutation } from '../data/address.queries';
// #endregion
export function useAddressListPage() {
    // #region 02 - Page & Toolbar
    useBsPageHeader();
    const t = useBsMessages();
    const { navigateWithinWorkspace } = useWorkspaceCommands();
    const [remove] = useDeleteAddressMutation();
    const deleting = useRef(false);
    const open = (id: string, tab: number = ADDRESS_IDS.addressDetail) => {
        void navigateWithinWorkspace(ADDRESS_IDS.address, tab, id);
    };
    const startAdd = () => {
        void navigateWithinWorkspace(ADDRESS_IDS.address, ADDRESS_IDS.addressDetail, null);
    };
    const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
    const grid = useAppPageGrid(columns, undefined, {
        add: startAdd,
        edit: (id) => open(id),
        delete: async (ids) => {
            void await deleteRows(ids);
        },
    });
    const gridRef = grid.gridRef;
    // #endregion
    // #region 04 - Module CRUD
    async function deleteRows(ids: string[], alreadyConfirmed = false): Promise<boolean> {
        if (!ids.length || deleting.current)
            return false;
        if (!alreadyConfirmed && !await confirmApp(`Delete ${ids.length} Address record(s)?`))
            return false;
        deleting.current = true;
        const removed: string[] = [];
        try {
            for (const id of ids) {
                await remove(Number(id)).unwrap();
                removed.push(id);
            }
            grid.notify.success(t('RecordsDeletedCount', '{{count}} record(s) deleted.', { count: removed.length }));
            return true;
        }
        catch (e) {
            const message = failureMessage(e);
            if (removed.length) grid.notify.warning(t('PartialDeleteOutcome', '{{done}} deleted; {{remaining}} not deleted. {{message}}', { done: removed.length, remaining: ids.length - removed.length, message }));
            else grid.notify.error(message);
            return false;
        }
        finally {
            if (removed.length) {
                const done = new Set(removed);
                gridRef.current?.setSelectedRowIds((gridRef.current?.getSelectedRowIds() ?? []).filter((id) => !done.has(id)));
                gridRef.current?.refresh();
            }
            deleting.current = false;
        }
    }
    // #endregion
    return {
        setColumns,
        gridRef,
        gridState: grid.gridState,
        onGridStateChange: grid.onGridStateChange,
        open,
        startAdd,
        deleteRows,
    };
}
