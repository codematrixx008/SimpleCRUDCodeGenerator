import { BsButtonControl } from 'my-bs-controls';
import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { reportClientError } from '../../../framework/diagnostics/reportClientError';
import { i18n } from '../../i18n/i18n';

export function ApplicationErrorFallback({ retry }: { retry?: () => void }) {
  const text = (key: string, fallback: string) => i18n.t(key, { ns: 'common', defaultValue: fallback });
  return <main className="main-area" style={{ padding: '2rem' }} role="alert">
    <h1>{text('logging.unexpectedTitle', 'This page could not be displayed.')}</h1>
    <p>{text('logging.unexpectedHelp', 'Try again, or return to the application. Reloading may discard unsaved changes.')}</p>
    {retry && <BsButtonControl variant="secondary" type="button" onClick={retry}>{text('logging.retry', 'Retry')}</BsButtonControl>}{' '}
    <BsButtonControl variant="secondary" type="button" onClick={() => window.location.assign('/app')}>{text('logging.home', 'Open application')}</BsButtonControl>
  </main>;
}
export function RouterErrorFallback() {
  const error = useRouteError();
  useEffect(() => reportClientError(error), [error]);
  return <ApplicationErrorFallback retry={() => window.location.reload()} />;
}
