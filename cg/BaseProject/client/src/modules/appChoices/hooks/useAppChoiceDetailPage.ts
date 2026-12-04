import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
import { ActionId, bsStandardAction, useBsForm } from 'my-bs-controls';
import { useEffect, useRef, useState } from 'react';
import { useBsPageActions, useBsPageContext, useBsPageHeader, useBsPendingPage, } from 'my-bs-controls';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { useModuleContext } from '../../../framework/pageFramework/hooks/useModuleContext';
import { loadAppChoiceGroups } from '../../appChoicesGroups/data/appChoiceGroupCatalog.api';
import type { AppChoiceGroupEntity } from '../../appChoicesGroups/model/AppChoiceGroupModel';
import { AppChoiceService } from '../data/appChoice.service';
import { APP_CHOICE_FORM_FIELDS } from '../config/appChoice.schema';
import { getCrudSaveFailure } from '../../../framework/data/api/crudSaveFailure';
import type { AppChoiceWrite } from '../model/AppChoiceModel';
import { APP_CHOICE_IDS } from '../ids';
function emptyChoice(): AppChoiceWrite {
    return {
        choiceCode: '',
        choiceName: '',
        notes: null,
        isActive: true,
    };
}
/** Owns the choice's draft and its API session; JSX stays in the Detail Form. */
export function useAppChoiceDetailPage() {
    const { refreshGroup } = useAppChoices();
    const page = useBsPageContext();
    const { contextIds } = useModuleContext();
    const requestedGroupId = contextIds['app-choice-group'];
    const { navigateWithinWorkspace } = useWorkspaceCommands();
    const id = page.recordId == null ? null : Number(page.recordId);
    const creating = id === null;
    const [values, setValues] = useState<AppChoiceWrite>(emptyChoice);
    const [baseline, setBaseline] = useState<AppChoiceWrite>(emptyChoice);
    const [groups, setGroups] = useState<AppChoiceGroupEntity[]>([]);
    const [loadedId, setLoadedId] = useState<number | null>(null);
    const [loading, setLoading] = useState(!creating);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const operationFeedback = useOperationFeedback();
    const savingRef = useRef(false);
    useBsPageHeader([
        { tab: 'App Choices', value: creating ? 'New' : values.choiceName || 'Detail' },
    ]);
    useEffect(() => {
        setLoadedId(null);
        const controller = new AbortController();
        setLoading(true);
        setMessage('');
        const load = async () => {
            const availableGroups = await loadAppChoiceGroups({ signal: controller.signal });
            if (controller.signal.aborted)
                return;
            setGroups(availableGroups.filter((group) => !group.isDeleted));
            if (id !== null) {
                if (!Number.isSafeInteger(id) || id < 1) {
                    throw Error('Invalid Choice ID');
                }
                const record = await AppChoiceService.get(id, { signal: controller.signal });
                if (controller.signal.aborted)
                    return;
                const next: AppChoiceWrite = {
                    groupId: record.groupId,

                    choiceCode: record.choiceCode,
                    choiceName: record.choiceName,
                    notes: record.notes,
                    isActive: record.isActive,
                };
                setValues(next);
                setBaseline(next);
                setLoadedId(record.id);
            }
            else {
                const next = emptyChoice();
                if (requestedGroupId !== undefined) {
                    const groupId = Number(requestedGroupId);
                    const group = availableGroups.find((item) => item.id === groupId && item.isActive && !item.isDeleted);
                    if (!Number.isSafeInteger(groupId) || !group) {
                        throw Error('The selected App Choice Group is unavailable');
                    }
                    next.groupId = group.id;
                }
                setValues(next);
                setBaseline(next);
            }
        };
        void load()
            .catch((issue) => {
            if (!controller.signal.aborted) {
                setMessage(issue instanceof Error ? issue.message : 'Load failed');
            }
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, [id, requestedGroupId]);
    const isDirty = JSON.stringify(values) !== JSON.stringify(baseline);
    const update = (changes: Partial<AppChoiceWrite>) => {
        setValues((previous) => ({ ...previous, ...changes }));
        setMessage('');
    };
    const validation = useBsForm({
        values,
        fields: APP_CHOICE_FORM_FIELDS,
        recordKey: page.scopeKey,
        onFieldChange: (field, value) => {
            if (field === 'groupId') {
                const selected = groups.find((group) => group.id === Number(value));
                update({ groupId: selected?.id });
            }
            else
                update({ [field]: value });
        },
    });
    const save = async (): Promise<boolean> => {
        if (loading || savingRef.current)
            return false;
        if (!validation.validateFields(APP_CHOICE_FORM_FIELDS.map((field) => field.field), true).isValid) {
            operationFeedback.invalid();
            return false;
        }
        savingRef.current = true;
        setSaving(true);
        try {
            const result = creating
                ? await AppChoiceService.create(values)
                : await AppChoiceService.update(id!, values);
            const saved: AppChoiceWrite = {
                groupId: result.groupId,

                choiceCode: result.choiceCode,
                choiceName: result.choiceName,
                notes: result.notes,
                isActive: result.isActive,
            };
            void refreshGroup(result.groupId, true);
            if (baseline.groupId && baseline.groupId !== result.groupId)
                void refreshGroup(baseline.groupId, true);
            setValues(saved);
            setBaseline(saved);
            validation.reset();
            operationFeedback.success();
            if (creating) {
                void navigateWithinWorkspace(APP_CHOICE_IDS.parent, APP_CHOICE_IDS.detail, String(result.id));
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
        if (saving || (isDirty && !await confirmApp('Discard unsaved Choice changes?'))) {
            return;
        }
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
                void navigateWithinWorkspace(APP_CHOICE_IDS.parent, APP_CHOICE_IDS.list);
            },
        }),
    ]);
    return {
        values,
        id,
        savedOwnerId: loadedId === id ? loadedId : null,
        creating,
        groups,
        validation,
        loading,
        saving,
        message,
        isDirty,
        save,
        cancel,
    };
}
