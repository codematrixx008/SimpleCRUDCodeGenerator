import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAddPhoneMutation, useSavePhoneMutation } from '../data/phone.queries';
import { PhoneService } from '../data/phone.service';
import { PHONE_FORM_FIELDS } from '../config/phone.schema';
import { useBsForm } from 'my-bs-controls';
import { getCrudSaveFailure } from '../../../framework/data/api/crudSaveFailure';
import { emptyPhone, phoneToForm } from '../model/PhoneModel';
import type { PhoneEntity, PhoneFormValues } from '../model/PhoneModel';
import type { SectionCrudFormProps, SectionCrudFormState, } from '../../../framework/sections/sectionCrudForm.types';
/** No coupling to GridId, a popup, or the parent Employee form. */
export type PhoneCrudSessionProps = SectionCrudFormProps<PhoneFormValues, PhoneEntity> & {
    owner?: {
        employeeId: string;
        displayName?: string;
    };
};
const initialValues = (props: PhoneCrudSessionProps): PhoneFormValues => props.source.kind === 'values'
    ? { ...props.source.values }
    : emptyPhone(props.owner?.employeeId ?? '');
export function usePhoneSectionCrudForm(props: PhoneCrudSessionProps) {
    const source = props.source;
    const mode = source.kind === 'id' ? 'edit' : source.mode;
    const recordId = source.kind === 'id' ? source.id : source.mode === 'edit' ? source.id : undefined;
    const idToLoad = source.kind === 'id' ? source.id : undefined;
    const ownerId = props.owner?.employeeId;
    const [values, setValues] = useState<PhoneFormValues>(() => initialValues(props));
    const [baseline, setBaseline] = useState<PhoneFormValues>(() => initialValues(props));
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [message, setMessage] = useState('');
    const operationFeedback = useOperationFeedback();
    const [loading, setLoading] = useState(Boolean(idToLoad));
    const [loaded, setLoaded] = useState(!idToLoad);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [retryKey, setRetryKey] = useState(0);
    const [saving, setSaving] = useState(false);
    const busyRef = useRef(false);
    const committedRef = useRef(false);
    const currentRef = useRef(values);
    const baselineRef = useRef(baseline);
    const callbackRef = useRef(props);
    callbackRef.current = props;
    const [addPhone] = useAddPhoneMutation();
    const [savePhone] = useSavePhoneMutation();
    const isDirty = useMemo(() => !loading && JSON.stringify(values) !== JSON.stringify(baseline), [values, baseline, loading]);
    // Values mode deliberately makes NO initial GET. A new approved session is
    // remounted by the host with a new stable key; prop churn never wipes a draft.
    useEffect(() => {
        if (!idToLoad)
            return;
        const controller = new AbortController();
        setLoading(true);
        setLoaded(false);
        setLoadError(null);
        setMessage('');
        void PhoneService.get(Number(idToLoad), {
            signal: controller.signal,
            headers: ownerId ? { 'X-PTS-Employee-Owner': ownerId } : undefined,
        })
            .then((row) => {
            if (controller.signal.aborted)
                return;
            if (row.phoneId !== Number(idToLoad))
                throw Error('Returned Phone ID does not match the requested record');
            if (ownerId && String(row.employeeId) !== ownerId)
                throw Error('Record is outside the current Employee');
            const next = phoneToForm(row);
            currentRef.current = next;
            baselineRef.current = { ...next };
            setValues(next);
            setBaseline({ ...next });
            setErrors({});
            setLoaded(true);
        })
            .catch((error) => {
            if (!controller.signal.aborted) {
                setLoaded(false);
                setLoadError(String(error));
                setMessage(`Load failed: ${String(error)}`);
            }
        })
            .finally(() => {
            if (!controller.signal.aborted)
                setLoading(false);
        });
        return () => controller.abort();
    }, [idToLoad, ownerId, retryKey]);
    const update = useCallback((changes: Partial<PhoneFormValues>) => {
        if (busyRef.current || committedRef.current || (idToLoad && !loaded))
            return;
        // Employee ownership is immutable even in a developer-supplied custom form.
        const { employeeId: _ignored, ...safeChanges } = changes;
        void _ignored;
        currentRef.current = { ...currentRef.current, ...safeChanges };
        setValues(currentRef.current);
        setErrors((previous) => Object.fromEntries(Object.entries(previous).filter(([name]) => !(name in safeChanges))));
    }, [idToLoad, loaded]);
    const validation = useBsForm({
        values,
        fields: PHONE_FORM_FIELDS,
        getValues: () => currentRef.current,
        recordKey: recordId ?? 'new',
        onFieldChange: (field, value) => reportedUpdate({ [field]: value }),
    });
    const save = useCallback(async (): Promise<boolean> => {
        if (busyRef.current || committedRef.current || loading || !loaded || loadError)
            return false;
        const draft = { ...currentRef.current };
        const issues = validation.validateFields(PHONE_FORM_FIELDS.map((field) => field.field), true).errors;
        if (ownerId && draft.employeeId !== ownerId)
            issues.employeeId = 'Employee ownership cannot change';
        if (mode === 'edit' && !recordId)
            issues.phoneId = 'Missing Phone record ID';
        setErrors(issues);
        if (Object.keys(issues).length > 0) {
            operationFeedback.invalid();
            return false;
        }
        busyRef.current = true; // synchronous gate: no duplicate POST/PATCH on rapid clicks
        setSaving(true);
        setMessage('');
        let saved: PhoneEntity;
        try {
            if (mode === 'add')
                saved = await addPhone({ ...draft, employeeId: Number(draft.employeeId) }).unwrap();
            else
                saved = await savePhone({
                    id: Number(recordId),
                    employeeOwner: ownerId,
                    changes: {
                        phoneType: draft.phoneType,
                        fullPhone: draft.fullPhone,
                        dial: draft.dial,
                        remarks: draft.remarks,
                    },
                }).unwrap();
            if (ownerId && String(saved.employeeId) !== ownerId) {
                // The write already happened; do not offer a second write as a retry.
                committedRef.current = true;
                setMessage('Phone saved, but the returned Employee owner does not match. Refresh the grid.');
                operationFeedback.notify.warning('Phone saved, but the returned Employee owner does not match. Refresh the grid.');
                return true;
            }
            committedRef.current = true;
            baselineRef.current = { ...draft };
            setBaseline({ ...draft });
        }
        catch (error) {
            const failure = getCrudSaveFailure(error);
            if (failure.errors) {
                validation.setExternalErrors(failure.errors);
                setErrors(failure.errors);
            }
            operationFeedback.failed(error);
            return false;
        }
        finally {
            busyRef.current = false;
            setSaving(false);
        }
        // Callback failures are refresh/host failures, NEVER a failed persistence.
        try {
            callbackRef.current.onSaved?.({
                operation: mode === 'add' ? 'created' : 'updated',
                id: String(saved.phoneId),
                record: saved,
            });
            operationFeedback.success();
        }
        catch (error) {
            setMessage(`Phone saved; host refresh failed: ${String(error)}`);
            operationFeedback.notify.warning(`Phone saved; host refresh failed: ${String(error)}`);
        }
        return true;
    }, [addPhone, savePhone, loading, loaded, loadError, ownerId, mode, recordId, validation]);
    const cancel = useCallback(async () => {
        if (busyRef.current || saving)
            return;
        const dirtyNow = JSON.stringify(currentRef.current) !== JSON.stringify(baselineRef.current);
        if (dirtyNow && !await confirmApp('Discard unsaved Phone changes?'))
            return;
        callbackRef.current.onCancelled?.();
    }, [saving]);
    const retry = useCallback(() => {
        if (!loading && !busyRef.current && idToLoad)
            setRetryKey((key) => key + 1);
    }, [loading, idToLoad]);
    const status: SectionCrudFormState = {
        isDirty,
        isLoading: loading,
        isSaving: saving,
        hasError: Boolean(message) || Object.keys(errors).length > 0,
    };
    // Synchronize status with the host on real state transitions, not on each
    // render; callbackRef avoids a render/callback dependency feedback loop.
    useEffect(() => {
        callbackRef.current.onStateChange?.(status);
    }, [status.isDirty, status.isLoading, status.isSaving, status.hasError]);
    // Notify before the next React commit when a field changes; host actions then
    // see the authoritative dirty state even if an Add/Edit follows immediately.
    const reportedUpdate = useCallback((changes: Partial<PhoneFormValues>) => {
        if (busyRef.current || committedRef.current || (idToLoad && !loaded))
            return;
        const { employeeId: _ignored, ...safeChanges } = changes;
        void _ignored;
        update(safeChanges);
        callbackRef.current.onStateChange?.({
            isDirty: JSON.stringify(currentRef.current) !== JSON.stringify(baselineRef.current),
            isLoading: loading,
            isSaving: saving,
            hasError: false,
        });
    }, [update, idToLoad, loaded, loading, saving]);
    return {
        mode,
        recordId,
        values,
        errors,
        message,
        loading,
        loaded,
        loadError,
        saving,
        isDirty,
        validation,
        update: reportedUpdate,
        save,
        cancel,
        retry,
    };
}
