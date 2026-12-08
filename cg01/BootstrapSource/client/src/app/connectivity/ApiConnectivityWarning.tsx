import { BsButtonControl } from 'my-bs-controls';
import { useBsMessages } from 'my-bs-controls';
import { retryApiConnectivity, useApiConnectivity } from './ApiConnectivityProvider';
export function ApiConnectivityWarning() {
  const state = useApiConnectivity();
  const text = useBsMessages();
  if (state.status !== 'offline' && state.status !== 'service-unavailable') return null;
  return <aside className="app-api-connectivity-warning" role="status" aria-live="polite" aria-atomic="true">
    <p>{state.status === 'offline'
      ? text('ApiConnectionUnavailable', 'Cannot reach the application API. Check your connection; unsaved changes remain on this page.')
      : text('ApiServiceUnavailable', 'The application API is reachable, but its data service is not ready. Try again shortly.')}</p>
    <BsButtonControl variant="secondary" type="button" className="app-navbar-card-action" onClick={retryApiConnectivity}>
      {text('Retry', 'Retry')}
    </BsButtonControl>
  </aside>;
}
