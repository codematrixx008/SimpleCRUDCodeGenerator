import { useBsMessages, useBsNotify } from 'my-bs-controls';
import { failureMessage, normalizeApiFailure } from '../data/api/apiFailure';

/** Explicit mutation owner feedback. Never emit for background reads. */
export function useOperationFeedback() {
  const notify = useBsNotify();
  const t = useBsMessages();
  return {
    notify,
    success: () => notify.success(t('SavedSuccessfully', 'Saved successfully')),
    invalid: () => notify.error(t('CorrectHighlightedFields', 'Correct the highlighted fields.')),
    failed: (error: unknown) => {
      const failure = normalizeApiFailure(error);
      if (failure.category === 'cancelled' || failure.message === 'The request was cancelled.') return;
      notify.error(failureMessage(error));
    },
  };
}
