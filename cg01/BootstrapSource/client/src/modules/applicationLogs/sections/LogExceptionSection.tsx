import { BsSectionForm, useBsMessages } from 'my-bs-controls';
import type { LogRecord } from '../model/ApplicationLogModel';
export function formatLogContext(value: string | null) {
  if (!value) return '—';
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}
export function LogExceptionSection({ log }: { log: LogRecord }) {
  const t = useBsMessages();
  return (
    <BsSectionForm
      appSectionId={200203}
      sectionId="application-log-exception"
      title={t('SavedExceptionContext', 'Saved Exception & Context')}
      bodyClassName="app-section-fields"
      defaultOpen
      collapsible
      keepMounted
    >
      <h3 className="h6">{t('SavedException', 'Saved exception')}</h3>
      <pre className="log-code">
        {log.exception ?? t('NoSavedException', 'No exception stack was saved for this event.')}
      </pre>
      <h3 className="h6">{t('SavedContext', 'Saved context')}</h3>
      <pre className="log-code">{formatLogContext(log.otherInfo)}</pre>
      {(log.exceptionTruncated || log.contextTruncated) && (
        <p role="status">
          {t('LogContentTruncated', 'Long saved content is truncated to the viewer limit.')}
        </p>
      )}
    </BsSectionForm>
  );
}
