import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addressOwnerHeaders, useAddAddressMutation, useSaveAddressMutation } from '../data/address.queries';
import { AddressService } from '../data/address.service';
import { ADDRESS_FORM_FIELDS } from '../config/address.schema';
import { useBsForm } from 'my-bs-controls';
import { getCrudSaveFailure } from '../../../framework/data/api/crudSaveFailure';
import { addressToForm, emptyAddress, formToAddress } from '../model/AddressModel';
import type { AddressEntity, AddressFormValues } from '../model/AddressModel';
import type { SectionCrudFormProps, SectionCrudFormState, } from '../../../framework/sections/sectionCrudForm.types';
/** Typed module extension of the one framework-wide Section CRUD contract. */
export type AddressCrudSessionProps = SectionCrudFormProps<AddressFormValues, AddressEntity> & {
    owner?: {
        entityTypeId: number;
        entityId: string;
        ownerTypeName?: string;
        displayName?: string;
    };
};
const initialValues = (props: AddressCrudSessionProps): AddressFormValues => props.source.kind === 'values'
    ? { ...props.source.values }
    : emptyAddress(props.owner ? String(props.owner.entityTypeId) : '', props.owner?.entityId ?? '');
/** Independent Address CRUD session; deliberately unrelated to its Popup/Inline/Grid host. */
export function useAddressSectionCrudForm(props: AddressCrudSessionProps) {
    const source = props.source;
    const mode = source.kind === 'id' ? 'edit' : source.mode;
    const recordId = source.kind === 'id' ? source.id : source.mode === 'edit' ? source.id : undefined;
    const idToLoad = source.kind === 'id' ? source.id : undefined;
    const ownerTypeId = props.owner?.entityTypeId;
    const ownerId = props.owner?.entityId;
    const [values, setValues] = useState<AddressFormValues>(() => initialValues(props));
    const [baseline, setBaseline] = useState<AddressFormValues>(() => initialValues(props));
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
    const [addAddress] = useAddAddressMutation();
    const [saveAddress] = useSaveAddressMutation();
    const isDirty = useMemo(() => !loading && JSON.stringify(values) !== JSON.stringify(baseline), [values, baseline, loading]);
    // A new session gets a fresh key from its host. Values Add/Edit have NO GET.
    useEffect(() => {
        if (!idToLoad)
            return;
        const controller = new AbortController();
        setLoading(true);
        setLoaded(false);
        setLoadError(null);
        setMessage('');
        void AddressService.get(Number(idToLoad), {
            signal: controller.signal,
            headers: addressOwnerHeaders(ownerTypeId !== undefined && ownerId !== undefined ? { entityTypeId: ownerTypeId, entityId: ownerId } : undefined),
        })
            .then((row) => {
            if (controller.signal.aborted)
                return;
            if (row.addressId !== Number(idToLoad))
                throw Error('Returned Address ID does not match the requested record');
            if (ownerTypeId !== undefined &&
                (row.entityTypeId !== ownerTypeId || row.entityId !== ownerId))
                throw Error('Address is outside the requested owner');
            const next = addressToForm(row);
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
    }, [idToLoad, ownerTypeId, ownerId, retryKey]);
    const update = useCallback((changes: Partial<AddressFormValues>) => {
        if (busyRef.current || committedRef.current || (idToLoad && !loaded))
            return;
        // Both owner keys are immutable, even if a custom developer form calls update.
        const { entityTypeId: _type, entityId: _id, ...safeChanges } = changes;
        void _type;
        void _id;
        currentRef.current = { ...currentRef.current, ...safeChanges };
        setValues(currentRef.current);
        setErrors((previous) => Object.fromEntries(Object.entries(previous).filter(([name]) => !(name in safeChanges))));
    }, [idToLoad, loaded]);
    const validation = useBsForm({
        values,
        fields: ADDRESS_FORM_FIELDS,
        getValues: () => currentRef.current,
        recordKey: recordId ?? 'new',
        onFieldChange: (field, value) => reportedUpdate({ [field]: value }),
    });
    const save = useCallback(async (): Promise<boolean> => {
        if (busyRef.current || committedRef.current || loading || !loaded || loadError)
            return false;
        const draft = { ...currentRef.current };
        const issues = validation.validateFields(ADDRESS_FORM_FIELDS.map((field) => field.field), true).errors;
        if (ownerTypeId !== undefined &&
            (draft.entityTypeId !== String(ownerTypeId) || draft.entityId !== ownerId))
            issues.entityId = 'Address owner cannot change';
        if (mode === 'edit' && !recordId)
            issues.addressId = 'Missing Address record ID';
        setErrors(issues);
        if (Object.keys(issues).length) {
            operationFeedback.invalid();
            return false;
        }
        busyRef.current = true; // synchronous guard prevents duplicate POST/PATCH
        setSaving(true);
        setMessage('');
        let saved: AddressEntity;
        try {
            if (mode === 'add')
                saved = await addAddress(ownerTypeId !== undefined && ownerId !== undefined ? { values: formToAddress(draft), owner: { entityTypeId: ownerTypeId, entityId: ownerId } } : formToAddress(draft)).unwrap();
            else
                saved = await saveAddress({
                    id: Number(recordId),
                    owner: ownerTypeId !== undefined && ownerId !== undefined ? { entityTypeId: ownerTypeId, entityId: ownerId } : undefined,
                    changes: {
                        addressType: draft.addressType,
                        completeAddress: draft.completeAddress,
                        map: draft.map,
                    },
                }).unwrap();
            committedRef.current = true; // write succeeded: never re-POST on host failures
            if (ownerTypeId !== undefined &&
                (saved.entityTypeId !== ownerTypeId || saved.entityId !== ownerId)) {
                setMessage('Address saved, but the returned owner does not match. Refresh the grid.');
                operationFeedback.notify.warning('Address saved, but the returned owner does not match. Refresh the grid.');
                return true;
            }
            if (mode === 'edit' && saved.addressId !== Number(recordId)) {
                setMessage('Address saved, but the returned record ID does not match. Refresh the grid.');
                operationFeedback.notify.warning('Address saved, but the returned record ID does not match. Refresh the grid.');
                return true;
            }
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
        try {
            callbackRef.current.onSaved?.({
                operation: mode === 'add' ? 'created' : 'updated',
                id: String(saved.addressId),
                record: saved,
            });
            operationFeedback.success();
        }
        catch (error) {
            setMessage(`Address saved; host refresh failed: ${String(error)}`);
            operationFeedback.notify.warning(`Address saved; host refresh failed: ${String(error)}`);
        }
        return true;
    }, [
        addAddress,
        saveAddress,
        loading,
        loaded,
        loadError,
        ownerTypeId,
        ownerId,
        mode,
        recordId,
        validation,
    ]);
    const cancel = useCallback(async () => {
        if (busyRef.current || saving)
            return;
        const dirtyNow = JSON.stringify(currentRef.current) !== JSON.stringify(baselineRef.current);
        if (dirtyNow && !await confirmApp('Discard unsaved Address changes?'))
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
    useEffect(() => {
        callbackRef.current.onStateChange?.(status);
    }, [status.isDirty, status.isLoading, status.isSaving, status.hasError]);
    const reportedUpdate = useCallback((changes: Partial<AddressFormValues>) => {
        if (busyRef.current || committedRef.current || (idToLoad && !loaded))
            return;
        const { entityTypeId: _type, entityId: _id, ...safeChanges } = changes;
        void _type;
        void _id;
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
