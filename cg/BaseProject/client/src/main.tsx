import React from 'react';
import ReactDOM from 'react-dom/client';
import App, { createApplicationRouter } from './App';
import { BsErrorBoundary } from 'my-bs-controls';
import { ApplicationErrorFallback } from './app/pages/system/ApplicationErrorFallback';
import { installBrowserErrorReporting, reportClientError } from './framework/diagnostics/reportClientError';
import './app/styles/app-theme.tokens.css';
import './app/styles/global.css';
import './app/styles/app-form.css';
import './app/styles/app-grid-theme.css';
import './app/styles/app-form-settings.css';


// Import the compiled library's extracted component styles in Junior mode.
// Developer mode resolves the same public entry to portable.css.
import 'my-bs-controls/runtime.css';
// Public MyBS form styles work with both developer source and compiled distribution.
// Do not import private package src/ paths; avoid Bootstrap reset and BsTanDataGrid CSS.
import 'my-bs-controls/styles/variables.css';
import 'my-bs-controls/styles/controls.css';
import 'my-bs-controls/styles/input.css';
import 'my-bs-controls/styles/number.css';
import 'my-bs-controls/styles/date.css';
import 'my-bs-controls/styles/combobox.css';
import './app/styles/app-control-bridge.css';
import './app/styles/app-page-layout.css';
import './app/tabOverflow.css';
import './app/styles/navigation-confirm.css';

installBrowserErrorReporting();
let router: ReturnType<typeof createApplicationRouter> | undefined;
try { router = createApplicationRouter(); } catch (error) { reportClientError(error); }
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><BsErrorBoundary scopeKey="application-root" onError={(error, info) => reportClientError(error, info.componentStack)}
    fallback={retry => <ApplicationErrorFallback retry={retry} />}>
    {router ? <App router={router} /> : <ApplicationErrorFallback retry={() => window.location.reload()} />}
  </BsErrorBoundary></React.StrictMode>
);
