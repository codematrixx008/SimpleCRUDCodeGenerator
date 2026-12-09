import { BsButtonControl, useBsMessages } from 'my-bs-controls';
import { normalizeApiFailure } from '../../../framework/data/api/apiFailure';

export function ApiErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const text = useBsMessages();
  const failure = normalizeApiFailure(error);
  if (failure.category === 'cancelled') return null;
  return <section role="alert">
    <p>{failure.status === 403 ? text('logging.denied', 'Access denied.') : failure.status === 404
      ? text('logging.notFound', 'The record is no longer available.') : failure.message}</p>
    {failure.traceId && <p>{text('logging.reference', 'Reference')}: <code>{failure.traceId}</code>{' '}
      <BsButtonControl variant="secondary" type="button" onClick={() => void navigator.clipboard?.writeText(failure.traceId!).catch(() => undefined)}>
        {text('logging.copyReference', 'Copy reference')}</BsButtonControl></p>}
    {retry && failure.status !== 403 && <BsButtonControl variant="secondary" type="button" onClick={retry}>{text('logging.retry', 'Retry')}</BsButtonControl>}
  </section>;
}
