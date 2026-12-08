import { failureMessage } from '../../../framework/data/api/apiFailure';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useRef, useState } from 'react';
import { useBsMessages, useBsPageHeader } from 'my-bs-controls';
import type { BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import { useAppPageGrid } from '../../../framework/pageFramework/grid/useAppPageGrid';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { APP_CHOICE_IDS } from '../ids';
import { AppChoiceService } from '../data/appChoice.service';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
export function useAppChoiceListPage() {
    useBsPageHeader();
    const t = useBsMessages();
    const { navigateWithinWorkspace } = useWorkspaceCommands();
    const { refreshGroup, refreshChoices } = useAppChoices();
    const deleting = useRef(false);
    const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
    const open = (id: string, tab = APP_CHOICE_IDS.detail as number) => void navigateWithinWorkspace(APP_CHOICE_IDS.parent, tab, id);
    const startAdd = () => void navigateWithinWorkspace(APP_CHOICE_IDS.parent, APP_CHOICE_IDS.detail, null);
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
        const affected = new Set<number>();
        try {
            for (const id of ids) {
                // Read the actual owner, not a possibly stale provider snapshot.
                const record = await AppChoiceService.get(Number(id));
                await AppChoiceService.remove(Number(id));
                removed.push(id);
                affected.add(record.groupId);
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
                if ([...affected].some(group => !Number.isInteger(group) || group <= 0))
                    void refreshChoices();
                else
                    for (const group of affected)
                        void refreshGroup(group, true);
            }
            deleting.current = false;
        }
    }
    return { ...grid, setColumns, open, startAdd, deleteRows };
}
