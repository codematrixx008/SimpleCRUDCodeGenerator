import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useEffect, useRef, useState } from 'react';
import { useBsForm, useBsMessages, useBsPageContext, useBsPendingPage } from 'my-bs-controls';
import { normalizeApiFailure } from '../../../framework/data/api/apiFailure';
import { USER_ROLE_FORM_FIELDS } from '../config/userRole.schema';
import type { UserRoleValues } from '../model/UserRoleModel';
import { useAssignUserRoleMutation } from '../data/userRole.queries';
export function useUserRoleAssignmentForm(userId: number, onSaved: () => void, onCancelled: () => void) {
    const t = useBsMessages();
    const page = useBsPageContext();
    const [values, setValues] = useState<UserRoleValues>({ roleId: null });
    const [assign] = useAssignUserRoleMutation();
    const [saving, setSaving] = useState(false);
    const feedback = useOperationFeedback();
    const running = useRef(false);
    const completed = useRef(false);
    const mounted = useRef(true);
    const request = useRef<ReturnType<typeof assign>>();
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            request.current?.abort();
        };
    }, [userId]);
    const form = useBsForm({
        values,
        fields: USER_ROLE_FORM_FIELDS,
        recordKey: userId,
        onFieldChange: (_field, value) => setValues({ roleId: value === '' || value === null ? null : Number(value) }),
    });
    async function save() {
        if (running.current)
            return false;
        const issues = form.validateFields(USER_ROLE_FORM_FIELDS.map((f) => f.field), true).errors;
        if (Object.keys(issues).length || values.roleId === null) { feedback.invalid(); return false; }
        running.current = true;
        setSaving(true);

        try {
            const call = assign({ userId, roleId: values.roleId });
            request.current = call;
            await call.unwrap();
            // The URL guard checks again before React commits the editor's unmount.
            completed.current = true;
            if (mounted.current)
                onSaved();
            return true;
        }
        catch (e) {
            if (mounted.current) {
                feedback.failed(e);
                form.setExternalErrors(normalizeApiFailure(e).errors ?? {});
            }
            return false;
        }
        finally {
            running.current = false;
            if (mounted.current)
                setSaving(false);
        }
    }
    const dirty = values.roleId !== null;
    const cancel = async () => {
        if (!running.current &&
            (!dirty || await confirmApp(t('ConfirmDiscardRecordChanges', 'Discard unsaved record changes?')))) {
            completed.current = true;
            onCancelled();
        }
    };
    useBsPendingPage(page.scopeKey, {
        isDirty: () => !completed.current && (dirty || running.current),
        save,
        discard: () => {
            if (running.current)
                return false;
            completed.current = true;
            onCancelled();
            return true;
        },
    }, true);
    return { form, saving, save, cancel };
}
