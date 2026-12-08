import './app/config/initializeFramework';
import { createBrowserRouter, createRoutesFromElements, Navigate, Outlet, Route, useLocation } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AuthProvider, useAuth } from './app/auth/AuthProvider';
import { getAccountSessionRevision } from './framework/userContext/accountSession';
import { ActivationPage, ForgotPasswordPage, LoginPage, RequireAccount } from './app/auth/AuthPages';
import { AppProviders } from './app/providers/AppProviders';
import { AppRuntimeProviders } from './app/providers/AppRuntimeProviders';
import { AppContainer } from './app/layout/AppContainer';
import { AppWorkspace } from './app/layout/workspace/AppWorkspace';
import { appWorkspaces } from './framework/registry/workspaceRegistry';
import { NotFoundPage } from './app/pages/system/NotFoundPage';
import { NotificationProvider } from './app/notifications/NotificationProvider';
import { NotificationOperationsPage } from './app/notifications/NotificationOperationsPage';
import { RouterErrorFallback } from './app/pages/system/ApplicationErrorFallback';

/** Preserve existing phone workspace bookmarks while using the valid route key. */
function LegacyPhoneWorkspaceRedirect() {
  const location = useLocation();
  return <Navigate replace to={{
    pathname: location.pathname.replace(/^\/app\/phoneNumbers(?=\/|$)/i, '/app/phone-numbers'),
    search: location.search,
    hash: location.hash,
  }} />;
}

// The signed-in layout stays mounted across workspace changes.
export function createApplicationRouter(basename = import.meta.env.BASE_URL) {
  return createBrowserRouter(createRoutesFromElements(
    <Route errorElement={<RouterErrorFallback />}>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/activate" element={<ActivationPage />} />
    <Route path="/reset-password" element={<ActivationPage reset />} />
    {appWorkspaces.some(workspace => workspace.key === 'phone-numbers') &&
      <Route path="/app/phoneNumbers/*" element={<LegacyPhoneWorkspaceRedirect />} />}
    {import.meta.env.DEV && <Route path="/dev/lookup-controls"
      lazy={() => import('./dev/lookup-controls-demo/LookupControlsDemo')} />}
    <Route element={<RequireAccount><NotificationProvider><Outlet /></NotificationProvider></RequireAccount>}>
    <Route path="/app/notification-operations" element={<NotificationOperationsPage />} />
    <Route element={<AppRuntimeProviders><AppContainer /></AppRuntimeProviders>}>
      <Route path="/" element={<AppWorkspace />} />
      <Route path="/app">
        <Route index element={<AppWorkspace />} />
        {appWorkspaces.map(workspace => (
          <Route key={workspace.key} path={workspace.key}>
            <Route index element={<AppWorkspace />} />
            {workspace.parentIds.length > 0 && <>
              <Route path="t/:parentId" element={<AppWorkspace />} />
              <Route path="t/:parentId/:childId" element={<AppWorkspace />} />
              <Route path="t/:parentId/:childId/r/:recordId" element={<AppWorkspace />} />
            </>}
          </Route>
        ))}
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Route>
    </Route>
    </Route>
  ), { basename });
}

function AccountApplication({ router }: { router: ReturnType<typeof createApplicationRouter> }) {
  const { account } = useAuth();
  return <AppProviders key={`${account?.userId ?? 0}:${getAccountSessionRevision()}`} account={account}>
    <RouterProvider router={router} useTransitions={false} />
  </AppProviders>;
}

export default function App({ router }: { router: ReturnType<typeof createApplicationRouter> }) {
  return <AuthProvider><AccountApplication router={router} /></AuthProvider>;
}
