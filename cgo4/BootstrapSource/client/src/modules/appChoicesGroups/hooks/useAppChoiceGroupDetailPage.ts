import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
import { ActionId, bsStandardAction, useBsForm } from 'my-bs-controls';
import { useEffect, useRef, useState } from 'react';
import { useBsPageContext, useBsPageHeader, useBsPageActions, useBsPendingPage, } from 'my-bs-controls';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { AppChoiceGroupService } from '../data/appChoiceGroup.service';
import { APP_CHOICE_GROUP_FORM_FIELDS } from '../config/appChoiceGroup.schema';
import { getCrudSaveFailure } from '../../../framework/data/api/crudSaveFailure';
import { APP_CHOICE_GROUP_IDS as IDs } from '../ids';
import type { AppChoiceGroupWrite } from '../model/AppChoiceGroupModel';
const emptyGroup = (): AppChoiceGroupWrite => ({
    groupKey: '',
    groupName: '',
    notes: null,
    isActive: true,
});
/** The hook owns loading, Save and navigation. JSX fields remain in DetailForm. */
export function useAppChoiceGroupDetailPage() {
    const { refreshChoices } = useAppChoices();
    const page = useBsPageContext();
    const { navigateWithinWorkspace } = useWorkspaceCommands();
    const id = page.recordId == null ? null : Number(page.recordId);
    const creating = id === null;
    const [values, setValues] = useState<AppChoiceGroupWrite>(emptyGroup);
    const [baseline, setBaseline] = useState<AppChoiceGroupWrite>(emptyGroup);
    const [loadedId, setLoadedId] = useState<number | null>(null);
    const [loading, setLoading] = useState(!creating);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const operationFeedback = useOperationFeedback();
    const savingRef = useRef(false);
    useBsPageHeader([
        { tab: 'App Choice Groups', value: creating ? 'New' : values.groupName || 'Detail' },
    ]);
    useEffect(() => {
        setLoadedId(null);
        if (id === null)
            return;
        if (!Number.isSafeInteger(id) || id < 1) {
            setMessage('Invalid Group ID');
            setLoading(false);
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        setMessage('');
        void AppChoiceGroupService.get(id, { signal: controller.signal })
            .then((record) => {
            if (controller.signal.aborted)
                return;
            const next: AppChoiceGroupWrite = {
                groupKey: record.groupKey,
                groupName: record.groupName,
                notes: record.notes,
                isActive: record.isActive,
            };
            setValues(next);
            setBaseline(next);
            setLoadedId(record.id);
        })
            .catch((issue) => {
            if (!controller.signal.aborted)
                setMessage(String(issue));
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, [id]);
    const isDirty = JSON.stringify(values) !== JSON.stringify(baseline);
    const update = (changes: Partial<AppChoiceGroupWrite>) => {
        setValues((previous) => ({ ...previous, ...changes }));
        setMessage('');
    };
    const validation = useBsForm({
        values,
        fields: APP_CHOICE_GROUP_FORM_FIELDS,
        recordKey: page.scopeKey,
        onFieldChange: (field, value) => update({ [field]: value }),
    });
    const save = async (): Promise<boolean> => {
        if (loading || savingRef.current)
            return false;
        if (!validation.validateFields(APP_CHOICE_GROUP_FORM_FIELDS.map((field) => field.field), true).isValid) {
            operationFeedback.invalid();
            return false;
        }
        savingRef.current = true;
        setSaving(true);
        try {
            const saved = creating
                ? await AppChoiceGroupService.create(values)
                : await AppChoiceGroupService.update(id!, values);
            const next = {
                groupKey: saved.groupKey,
                groupName: saved.groupName,
                notes: saved.notes,
                isActive: saved.isActive,
            };
            setValues(next);
            setBaseline(next);
            void refreshChoices();
            validation.reset();
            operationFeedback.success();
            if (creating) {
                void navigateWithinWorkspace(IDs.parent, IDs.detail, String(saved.id));
            }
            return true;
        }
        catch (issue) {
            const failure = getCrudSaveFailure(issue);
            if (failure.errors)
                validation.setExternalErrors(failure.errors);
            operationFeedback.failed(issue);
            return false;
        }
        finally {
            savingRef.current = false;
            setSaving(false);
        }
    };
    const cancel = async () => {
        if (saving || (isDirty && !await confirmApp('Discard unsaved Group changes?')))
            return;
        setValues(baseline);
        validation.reset();
        setMessage('');
    };
    useBsPendingPage(page.scopeKey, {
        isDirty: () => isDirty || saving,
        save,
        discard: () => !saving,
    });
    useBsPageActions([
        bsStandardAction(ActionId.Cancel, {
            quickOrder: 2,
            disabled: saving || loading || !isDirty,
            onClick: cancel,
        }),
        bsStandardAction(ActionId.Save, {
            quickOrder: 0,
            disabled: loading || saving || !isDirty,
            onClick: () => {
                void save();
            },
        }),
        bsStandardAction(ActionId.BackToList, {
            disabled: saving,
            onClick: () => {
                void navigateWithinWorkspace(IDs.parent, IDs.list);
            },
        }),
    ]);
    return { values, id, savedOwnerId: loadedId === id ? loadedId : null, creating, loading, saving, isDirty, validation, message, save, cancel };
}
