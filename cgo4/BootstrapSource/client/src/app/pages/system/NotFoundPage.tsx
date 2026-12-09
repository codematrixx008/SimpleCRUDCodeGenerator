import { useBsMessages } from 'my-bs-controls';
/** Fallback route, inside the shared layout; invalid URLs normally use RouteStatus. */
export function NotFoundPage() {
  const uiText = useBsMessages();
  return <main className="main-area"><div className="workspace-page">
    <h1>{uiText("RecordOrPageNotFound", "Record or page not found")}</h1><p role="alert">{uiText("PageUnavailable", "This page is not available.")}</p>
  </div></main>;
}
