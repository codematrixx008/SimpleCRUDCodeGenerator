import { useSectionToolbarActionIds } from '../../../framework/pageFramework/toolbar/useSectionToolbarActionIds';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
import type { BsSectionShellProps } from 'my-bs-controls';
import { useState } from 'react';
import { BsSectionGrid } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useOwnerSectionGrid } from '../../../framework/gridById/useOwnerSectionGrid';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { AppChoiceService } from '../../appChoices/data/appChoice.service';
import { APP_CHOICE_IDS } from '../../appChoices/ids';
interface ChoiceRow {
    id: number;
    [key: string]: unknown;
}
interface GroupChoicesSectionProps extends Pick<BsSectionShellProps, 'appSectionId'> {
    groupId: number;
    groupName: string;
}
/**
 * Reuses the normal owner-scoped Section Grid. The grid only displays records;
 * all Choice writes still use the existing full CRUD module and service.
 */
export function AppChoiceGroupChoicesSection({ groupId, groupName, appSectionId, }: GroupChoicesSectionProps) {
    const { navigateTo } = useWorkspaceCommands();
    const { refreshGroup } = useAppChoices();
    const [error, setError] = useState('');
    const [deleting, setDeleting] = useState(false);
    const grid = useOwnerSectionGrid<ChoiceRow>(APPLICATION_GRID_IDS.groupChoices, { group: groupId }, `${groupName} Choices`, useSectionToolbarActionIds('group-choices'));
    const openAdd = () => {
        setError('');
        void navigateTo('app-choices', APP_CHOICE_IDS.parent, APP_CHOICE_IDS.detail, null, {
            'app-choice-group': String(groupId),
        });
    };
    const openEdit = async (id: string) => {
        setError('');
        try {
            const choice = await AppChoiceService.get(Number(id));
            if (choice.groupId !== groupId) {
                throw Error('Choice belongs to another group');
            }
            await navigateTo('app-choices', APP_CHOICE_IDS.parent, APP_CHOICE_IDS.detail, String(choice.id));
        }
        catch (issue) {
            setError(issue instanceof Error ? issue.message : 'Unable to open Choice');
        }
    };
    const deleteChoices = async (ids: string[]) => {
        if (deleting || ids.length === 0) {
            return;
        }
        if (!await confirmApp(`Delete ${ids.length} Choice(s)?`)) {
            return;
        }
        setDeleting(true);
        setError('');
        let deletedCount = 0;
        const affected = new Set<number>();
        try {
            // Confirm every owner before applying the first destructive mutation.
            const records = await Promise.all(ids.map((id) => AppChoiceService.get(Number(id))));
            if (!records.every((choice) => choice.groupId === groupId)) {
                throw Error('Selected Choices are outside the current group');
            }
            for (const choice of records) {
                await AppChoiceService.remove(choice.id);
                deletedCount += 1;
                affected.add(choice.groupId);
            }
            grid.clearSelection();
        }
        catch (issue) {
            const details = issue instanceof Error ? issue.message : 'Delete failed';
            setError(`${deletedCount ? `${deletedCount} Choice(s) deleted. ` : ''}${details}`);
        }
        finally {
            for (const group of affected)
                void refreshGroup(group, true);
            grid.refresh();
            setDeleting(false);
        }
    };
    return (<>
      <BsSectionGrid<ChoiceRow> key={groupId} title={`${groupName} Choices`} sectionId="group-choices" appSectionId={appSectionId} rows={[]} readOnly={deleting} actions={{
            add: openAdd,
            edit: (id: string) => {
                void openEdit(id);
            },
            delete: async (ids: string[]) => {
                void await deleteChoices(ids);
            },
        }} renderToolbar={grid.renderToolbar} renderGrid={grid.renderGrid} clearSelection={grid.clearSelection}/>
      {error && <p role="alert">{error}</p>}
    </>);
}
