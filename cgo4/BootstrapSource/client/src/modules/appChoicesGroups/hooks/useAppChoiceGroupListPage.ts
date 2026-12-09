import { failureMessage } from '../../../framework/data/api/apiFailure';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useRef, useState } from 'react';
import { useBsMessages, useBsPageHeader } from 'my-bs-controls';
import type { BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import { useAppPageGrid } from '../../../framework/pageFramework/grid/useAppPageGrid';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { APP_CHOICE_GROUP_IDS } from '../ids';
import { AppChoiceGroupService } from '../data/appChoiceGroup.service';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
export function useAppChoiceGroupListPage() {
    useBsPageHeader();
    const t = useBsMessages();
    const { navigateWithinWorkspace } = useWorkspaceCommands();
    const { refreshChoices } = useAppChoices();
    const deleting = useRef(false);
    const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
    const open = (id: string, tab = APP_CHOICE_GROUP_IDS.detail as number) => void navigateWithinWorkspace(APP_CHOICE_GROUP_IDS.parent, tab, id);
    const startAdd = () => void navigateWithinWorkspace(APP_CHOICE_GROUP_IDS.parent, APP_CHOICE_GROUP_IDS.detail, null);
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
                await AppChoiceGroupService.remove(Number(id));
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
                void refreshChoices();
            }
            deleting.current = false;
        }
    }
    return { ...grid, setColumns, open, startAdd, deleteRows };
}
