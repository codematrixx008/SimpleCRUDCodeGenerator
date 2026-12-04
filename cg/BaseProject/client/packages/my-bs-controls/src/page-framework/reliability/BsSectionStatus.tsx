/** Status refers to the owner's save boundary: a form section is never independently saved. */
export type BsSectionStatusKind = 'loading' | 'saving' | 'dirty' | 'invalid' | 'error' | 'saved' | 'local-only';
export interface BsSectionStatusState { kind: BsSectionStatusKind; message?: string }
const labels: Record<BsSectionStatusKind, string> = {
  loading: 'Loading…', saving: 'Saving…', dirty: 'Unsaved changes',
  invalid: 'Invalid', error: 'Error', saved: 'Saved', 'local-only': 'Local only',
};
export function BsSectionStatus({ status }: { status?: BsSectionStatusState | null }) {
  if (!status) return null;
  return <span role="status" className={`bs-section-status bs-section-status--${status.kind}`}
    title={status.message}>{labels[status.kind]}</span>;
}
