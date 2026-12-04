import { Suspense, type ComponentType, type ReactNode, type ErrorInfo } from 'react';
import { BsPageContextProvider, type BsPageContextValue } from '../runtime/BsPageRuntime';
import { BsErrorBoundary } from '../reliability/BsErrorBoundary';
import { BsPageStatus } from '../reliability/BsPageStatus';
/** Module-agnostic leaf boundary. No application imports. */
export function BsPageHost({ context, component: Component, fallback = <BsPageStatus />, onError, onRetry, retryKey = 0 }: {
  context: BsPageContextValue; component: ComponentType; fallback?: ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
  onRetry?: () => void; retryKey?: number;
}) {
  return <BsPageContextProvider value={context}>
    <BsErrorBoundary scopeKey={context.scopeKey} title="This page could not be displayed." onError={onError} onRetry={onRetry}>
      <Suspense fallback={fallback}><Component key={`${context.scopeKey}:${retryKey}`}/></Suspense>
    </BsErrorBoundary>
  </BsPageContextProvider>;
}
