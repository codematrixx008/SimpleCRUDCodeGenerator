import { APP_CHOICE_GROUP_IDS } from '../../../framework/dropdowns/choices/appChoiceGroupIds';
import { failureMessage } from '../../../framework/data/api/apiFailure';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { BsCheckboxControl } from 'my-bs-controls';
import { BsStatusIndicator, useBsMessages, useBsPageHeader } from 'my-bs-controls';
import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import type { BsEnterpriseColumnConfig, BsEnterpriseCellRenderer, BsEnterpriseGridApi, BsEnterpriseGridRow, } from 'my-bs-controls/enterprise-grid';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
import { useAppPageGrid } from '../../../framework/pageFramework/grid/useAppPageGrid';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { useDeleteEmployeeMutation } from '../data/employee.queries';
import { EMPLOYEES_IDS } from '../ids';
/** Employee List uses the same GridId navigation and toolbar as other modules. */
export function useEmployeeListPage() {
    const uiText = useBsMessages();
    const { appChoices } = useAppChoices();
    useBsPageHeader();
    const [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
    const { navigateWithinWorkspace, invalidateRecords } = useWorkspaceCommands();
    const [remove] = useDeleteEmployeeMutation();
    const deleting = useRef(false);
    const chooser = useRef<() => void>(() => { });
    const registerChooser = useCallback((open: () => void) => {
        chooser.current = open;
    }, []);
    const open = (id: string | number, tab: number = EMPLOYEES_IDS.employeeDetail) => {
        void navigateWithinWorkspace(EMPLOYEES_IDS.employee, tab, String(id));
    };
    const startAdd = () => {
        void navigateWithinWorkspace(EMPLOYEES_IDS.employee, EMPLOYEES_IDS.employeeDetail, null);
    };
    const grid = useAppPageGrid(columns, undefined, {
        add: startAdd,
        edit: (id) => open(id),
        delete: async (ids) => {
            void await deleteRows(ids);
        },
        chooseColumns: () => chooser.current(),
    });
    const gridRef = grid.gridRef as RefObject<BsEnterpriseGridApi<BsEnterpriseGridRow>>;
    async function deleteRows(ids: string[], alreadyConfirmed = false): Promise<boolean> {
        if (!ids.length || deleting.current)
            return false;
        if (!alreadyConfirmed && !await confirmApp(`Delete ${ids.length} selected Employee record(s)?`))
            return false;
        deleting.current = true;
        const deleted: string[] = [];
        try {
            for (const id of ids) {
                await remove(Number(id)).unwrap();
                deleted.push(id);
            }
            const message = uiText('RecordsDeletedCount', '{{count}} record(s) deleted.', { count: deleted.length });
            grid.notify.success(message);
            return true;
        }
        catch (error) {
            const message = failureMessage(error);
            if (deleted.length) grid.notify.warning(uiText('PartialDeleteOutcome', '{{done}} deleted; {{remaining}} not deleted. {{message}}', { done: deleted.length, remaining: ids.length - deleted.length, message }));
            else grid.notify.error(message);
            return false;
        }
        finally {
            if (deleted.length) {
                await invalidateRecords('employee', deleted);
                const removed = new Set(deleted);
                gridRef.current?.setSelectedRowIds((gridRef.current?.getSelectedRowIds() ?? []).filter((id) => !removed.has(id)));
            }
            deleting.current = false;
        }
    }
    // The Employee GridId metadata uses these named renderers.
    const renderers = useMemo<Record<string, BsEnterpriseCellRenderer<BsEnterpriseGridRow>>>(() => ({
        employeeActive: ({ value }) => {
            if (value == null || value === '')
                return '—';
            const active = value === true || value === 'true' || value === 1 || value === '1';
            return (<BsStatusIndicator controlType="STS" label={active ? uiText('Active', 'Active') : uiText('Inactive', 'Inactive')} tone={active ? 'success' : 'neutral'}/>);
        },
        employmentStatus: ({ value, column }) => {
            if (value == null || value === '')
                return '—';
            const id = String(value);
            const label = column.displayValueLabel?.(id) ?? id;
            const choice = appChoices.find((item) => item.groupId === APP_CHOICE_GROUP_IDS.employeeStatus && item.id === id);
            return (<BsStatusIndicator controlType="STS" label={label} tone={choice?.code === 'active' ? 'success' : 'neutral'}/>);
        },
        phoneLink: ({ value }: {
            value: unknown;
        }) => value ? (<a href={`tel:${String(value).replace(/[^+\d]/g, '')}`} onClick={(e) => e.stopPropagation()}>
            {String(value)}
          </a>) : ('—'),
        demoBoolean: ({ value }: {
            value: unknown;
        }) => value == null ? ('—') : (<BsCheckboxControl checked={value === true || value === 'true'} aria-label={uiText('DemoActive', 'Demo Active')} disabled readOnly/>),
        demoEmail: ({ value }: {
            value: unknown;
        }) => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? (<a href={`mailto:${value}`} onClick={(e) => e.stopPropagation()}>
            {value}
          </a>) : ('—'),
        demoWebsite: ({ value }: {
            value: unknown;
        }) => typeof value === 'string' && /^https?:\/\/[^\s]+$/i.test(value) ? (<a href={value} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
            {value}
          </a>) : ('—'),
    }), [appChoices, uiText]);
    return {
        registerChooser,
        setColumns,
        gridRef,
        gridState: grid.gridState,
        onGridStateChange: grid.onGridStateChange,
        open,
        startAdd,
        deleteRows,
        renderers,
    };
}
