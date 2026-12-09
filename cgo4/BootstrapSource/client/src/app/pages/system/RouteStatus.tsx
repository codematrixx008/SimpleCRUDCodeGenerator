import { BsButtonControl } from 'my-bs-controls';
import { useBrowserPageTitle } from '../../layout/workspace/useBrowserPageTitle';
import { useBsMessages } from 'my-bs-controls';
import { appBrand } from '../../config/branding';
import type { AppRouteError } from '../../../framework/navigation/router/resolveAppRoute';
/** Used only during bootstrap or invalid/unavailable links; valid screens are unchanged. */
export function RouteStatus({error,onRetry,onList}:{error:AppRouteError|null;onRetry:()=>void;onList:()=>void}){
  const uiText = useBsMessages();
  useBrowserPageTitle(error?uiText('PageUnavailable','Page unavailable'):uiText('LoadingPage','Loading page'),'');
  return <main className="main-area"><div className="workspace-page">
    <h1>{error?error.status===403?'Access denied':error.status===404?'Record or page not found':error.status===400?'Select a record or check this link':'Unable to load page':'Loading page…'}</h1>
    {error&&<><p role="alert">{error.message}</p><BsButtonControl variant="secondary" type="button" onClick={onList}>{uiText("OpenWorkspace", "Open workspace")}</BsButtonControl>{error.status>=500&&<BsButtonControl variant="secondary" type="button" onClick={onRetry}>{uiText("RetryPage", "Retry page")}</BsButtonControl>}</>}
  </div><footer className="app-footer"><span>© 2026 {appBrand.displayName} · UI demonstration</span></footer></main>;
}
