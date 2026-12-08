import { failureMessage } from '../../../framework/data/api/apiFailure';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useRef, useState } from 'react';
import { useBsMessages, useBsPageHeader } from 'my-bs-controls';
import type { BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import { useAppPageGrid } from '../../../framework/pageFramework/grid/useAppPageGrid';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { COUNTRY_IDS } from '../ids';
import { useDeleteCountryMutation } from '../data/country.queries';
export function useCountryListPage() {
    useBsPageHeader();
    const t = useBsMessages();
    const { navigateWithinWorkspace } = useWorkspaceCommands();
    const [remove] = useDeleteCountryMutation();
    const deleting = useRef(false);
    const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
    const open = (id: string, tab = COUNTRY_IDS.countryDetail as number) => void navigateWithinWorkspace(COUNTRY_IDS.country, tab, id);
    const startAdd = () => void navigateWithinWorkspace(COUNTRY_IDS.country, COUNTRY_IDS.countryDetail, null);
    const grid = useAppPageGrid(columns, undefined, {
        add: startAdd,
        edit: open,
        delete: async (ids) => void await deleteRows(ids),
    });
    async function deleteRows(ids: string[], confirmed = false) {
        if (!ids.length ||
            deleting.current ||
            (!confirmed && !await confirmApp(t('ConfirmDeleteSelected', 'Delete selected?'))))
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
        catch (error) {
            const message = failureMessage(error);
            if (removed.length) grid.notify.warning(t('PartialDeleteOutcome', '{{done}} deleted; {{remaining}} not deleted. {{message}}', { done: removed.length, remaining: ids.length - removed.length, message }));
            else grid.notify.error(message);
            return false;
        }
        finally {
            if (removed.length) {
                const target = grid.gridRef.current;
                target?.setSelectedRowIds(target.getSelectedRowIds().filter((id) => !removed.includes(id)));
                target?.refresh();
            }
            deleting.current = false;
        }
    }
    return { ...grid, setColumns, open, startAdd, deleteRows };
}
