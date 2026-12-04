import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useEffect, useRef, useState } from 'react';
import { useBsMessages } from 'my-bs-controls';
import { useApplyUserSecurityMutation } from '../data/userSecurity.queries';
import type { UserSecurityAction } from '../model/UserSecurityModel';
export function useUserSecurityAction(id: number) {
    const t = useBsMessages();
    const [apply] = useApplyUserSecurityMutation();
    const [busy, setBusy] = useState(false);
    const feedback = useOperationFeedback();
    const [error, setError] = useState(false);
    const request = useRef<ReturnType<typeof apply>>();
    const mounted = useRef(true);
    const running = useRef(false);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            request.current?.abort();
        };
    }, [id]);
    async function run(input: UserSecurityAction) {
        if (running.current ||
            !await confirmApp(input.action === 'change-email'
                ? t('ConfirmVerifiedAccountEmail', 'Confirm the new address belongs to this user. Updating it revokes existing sessions and pending credential links.')
                : t('ConfirmUserSecurityAction', 'Apply this action to the selected user?')))
            return false;
        running.current = true;
        setBusy(true);

        setError(false);
        try {
            const call = apply({ id, input });
            request.current = call;
            await call.unwrap();
            if (mounted.current)
                feedback.notify.success(t('UserActionCompleted', 'User action completed.'));
            return true;
        }
        catch (e) {
            if (mounted.current) {
                setError(true);
                feedback.failed(e);
            }
            return false;
        }
        finally {
            running.current = false;
            if (mounted.current)
                setBusy(false);
        }
    }
    return { run, busy, error };
}
