import '../../src/app/config/initializeFramework';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { BsToastMessage } from 'my-bs-controls';
import { AuthProvider, useAuth } from '../../src/app/auth/AuthProvider';
import { AppProviders } from '../../src/app/providers/AppProviders';
import { NotificationProvider } from '../../src/app/notifications/NotificationProvider';
import { AppRuntimeProviders } from '../../src/app/providers/AppRuntimeProviders';
import { AppOverlays } from '../../src/app/layout/overlays/AppOverlays';
import { useApplicationFrame } from '../../src/framework/runtime/applicationUi';
import { getAccountSessionRevision } from '../../src/framework/userContext/accountSession';
import { DropdownOptionsSchemaFixture } from './DropdownOptionsSchemaFixture';
import { DropdownOptionsGridContent } from './DropdownOptionsGridContent';
import '../../src/app/styles/app-theme.tokens.css';
import '../../src/app/styles/global.css';
import '../../src/app/styles/app-form.css';
import '../../src/app/styles/app-grid-theme.css';
import 'my-bs-controls/runtime.css';

function FixturePage() {
  const [value, setValue] = useState('');
  const { toast, setToast } = useApplicationFrame();
  return <main><DropdownOptionsSchemaFixture/>
    <DropdownOptionsGridContent value={value} onChange={setValue}/>
    <output data-testid="grid-selection">{value}</output>
    <BsToastMessage message={toast} onDismiss={() => setToast('')}/>
    <AppOverlays/>
  </main>;
}
// Memory router owns an ordinary application address, not a production test route.
const router = createMemoryRouter([{ path: '*', element: <NotificationProvider><AppRuntimeProviders><FixturePage/></AppRuntimeProviders></NotificationProvider> }], { initialEntries: ['/app/employee'] });
function AuthenticatedFixture() {
  const { account, status } = useAuth();
  if (!account || status !== 'ready') return <p role="status">Restore an authenticated disposable test account first.</p>;
  return <AppProviders key={`${account.userId}:${getAccountSessionRevision()}`} account={account}><RouterProvider router={router} useTransitions={false}/></AppProviders>;
}
createRoot(document.getElementById('root')!).render(<AuthProvider><AuthenticatedFixture/></AuthProvider>);
