import { useCallback } from 'react';
import { useBsMessages } from 'my-bs-controls';
import { normalizeApiFailure } from '../../framework/data/api/apiFailure';

const knownMessages: Record<string, string> = {
  "At most 100 saved drafts are allowed per administrator.": "NotificationDraftLimit",
  "Invalid notification module scope.": "NotificationInvalidModuleScope",
  "Draft changed in another session. Reload before saving.": "NotificationErrorDraftConflict",
  "Draft changed or was already discarded. Reload.": "NotificationErrorDraftDiscardConflict",
  "Notification policy changed. Reload and confirm the current policy before publishing.": "NotificationErrorPolicyConflict",
  "Policy changed in another session. Reload.": "NotificationErrorPolicyEditConflict",
  "Priority is already assigned to another current policy.": "NotificationErrorPriorityConflict",
  "Recipient is not eligible for a reminder or was reminded in the last 15 minutes.": "NotificationErrorReminderCooldown",
  "No unresolved active or scheduled recipients remain.": "NotificationErrorNoUnresolved",
  "Application locks cannot target an active Administrator role holder.": "NotificationErrorAdminLockDenied",
  "Delegated notification sender is no longer authorized.": "NotificationErrorDelegationRevoked",
  "Enter comma-separated positive numeric IDs.": "NotificationErrorInvalidIds",
  "Audience preview exceeds the 1000-account limit.": "NotificationErrorAudienceLimit",
  "Choose all active accounts or one or more audience selectors.": "NotificationErrorAudienceRequired",
};

export function useNotificationFeedback() {
  const t = useBsMessages();
  return useCallback((issue: unknown, fallback: string) => {
    const failure = normalizeApiFailure(issue);
    const message = failure.message.replace(/ \(Reference: [^)]+\)$/, '');
    const key = knownMessages[message];
    const result = key ? t(key, message)
      : failure.category === 'network' || failure.category === 'timeout' ? t('NotificationRequestUnavailable', 'Connection unavailable. Check the server and try again.')
      : failure.status === 403 ? t('NotificationRequestDenied', 'You are not authorized for this notification action.')
      : failure.status === 409 ? t('NotificationRequestConflict', 'The notification changed. Reload and try again.')
      : failure.status === 422 ? t('NotificationRequestInvalid', 'Check the notification values and try again.')
      : failure.status == null && issue instanceof Error ? issue.message : fallback;
    return failure.traceId ? `${result} (${t('logging.reference', 'Reference')}: ${failure.traceId})` : result;
  }, [t]);
}
