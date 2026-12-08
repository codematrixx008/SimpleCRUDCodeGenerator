import { useRetainedGridView } from '../../../framework/gridById/useRetainedGridView';
import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { useSectionToolbarActionIds } from '../../../framework/pageFramework/toolbar/useSectionToolbarActionIds';
import { filterRegisteredCustomActions } from '../../../framework/pageFramework/toolbar/toolbarVisibility';
import { userRoleToolbarIds } from '../config/userToolbarActions';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useEffect, useRef, useState } from 'react';
import { ActionId, useBsMessages } from 'my-bs-controls';
import { BsDataGrid, BsGridToolbar, type BsEnterpriseColumnConfig, type BsEnterpriseGridApi, type BsEnterpriseGridRow, } from 'my-bs-controls/enterprise-grid';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useRemoveUserRolesMutation } from '../data/userRole.queries';
import { Plus, Unlink, RefreshCw } from 'lucide-react';
export function useUserRolesSection(userId: number) {
    const t = useBsMessages();
    const [editing, setEditing] = useState(false);
    const feedback = useOperationFeedback();
    const [error, setError] = useState(false);
    const [remove, { isLoading }] = useRemoveUserRolesMutation();
    const running = useRef(false);
    const mounted = useRef(true);
    const request = useRef<ReturnType<typeof remove>>();
    const gridRef = useRef<BsEnterpriseGridApi<BsEnterpriseGridRow>>(null);
    const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
    const [state, setState] = useRetainedGridView(APPLICATION_GRID_IDS.userRoles, { userId });
    const chooser = useRef<() => void>();
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            request.current?.abort();
        };
    }, [userId]);
    const selected = state?.selectedRowIds ?? [];
    const refresh = () => gridRef.current?.refresh();
    const saved = () => {
        setEditing(false);
        setError(false);
        feedback.notify.success(t('RoleAssigned', 'Role assigned.'));
        gridRef.current?.clearSelection();
        refresh();
    };
    async function removeSelected() {
        if (running.current ||
            editing ||
            !selected.length ||
            !await confirmApp(t('ConfirmRemoveUserRoles', 'Remove the selected Role assignments from this User?')))
            return;
        running.current = true;

        setError(false);
        try {
            const call = remove({ userId, assignmentIds: selected.map(Number) });
            request.current = call;
            await call.unwrap();
            if (mounted.current) {
                feedback.notify.success(t('RolesRemoved', 'Role assignments removed.'));
                gridRef.current?.clearSelection();
                refresh();
            }
        }
        catch (e) {
            if (mounted.current) {
                setError(true);
                feedback.failed(e);
            }
        }
        finally {
            running.current = false;
        }
    }
    const effectiveActions = useSectionToolbarActionIds('user-roles');
    const title = t('AssignedRoles', 'Assigned Roles');
    const renderToolbar = () => (<BsGridToolbar variant="section" title={title} gridRef={gridRef} state={state} columns={columns} readOnly allowEdit={false} allowExport={false} onAdd={() => { }} onEdit={() => { }} onDelete={() => { }} onRefresh={() => gridRef.current?.refreshConfiguration ? gridRef.current.refreshConfiguration() : refresh()} onChooseColumns={() => chooser.current?.()} toolbarActionIds={effectiveActions?.filter(id => id !== ActionId.Refresh) ?? [ActionId.Filter, ActionId.Sort, ActionId.ChooseColumns, ActionId.Settings]} sectionActions={filterRegisteredCustomActions([
            {
                id: 'assign-role',
                label: t('AssignRole', 'Assign Role'),
                icon: Plus,
                disabled: editing || isLoading,
                onClick: () => {
                    setEditing(true);

                },
            },
            {
                id: 'remove-user-roles',
                label: t('RemoveAssignedRoles', 'Remove selected assignments'),
                icon: Unlink,
                disabled: editing || isLoading || !selected.length,
                onClick: async () => void await removeSelected(),
            },
            {
                id: 'refresh-user-roles',
                label: t('Refresh', 'Refresh'),
                icon: RefreshCw,
                onClick: refresh,
            },
        ], userRoleToolbarIds, effectiveActions)}/>);
    const renderGrid = () => (<BsDataGrid mode="gridId" gridId={APPLICATION_GRID_IDS.userRoles} contextIds={{ userId }} fillViewport={false} gridRef={gridRef} gridState={state} onStateChange={setState} onColumnsReady={setColumns} enableColumnChooser chooserGridName={title} onChooseColumnsReady={(open) => {
            chooser.current = open;
        }} config={{
            mode: 'server-pagination',
            pageSize: 10,
            defaultSort: [{ columnId: '85110', direction: 'desc' }],
            density: 'compact',
            showToolbar: false,
            showFooter: true,
            readOnly: true,
        }}/>);
    return {
        renderToolbar,
        renderGrid,
        editing,
        saved,
        cancel: () => setEditing(false),
        error,
    };
}
