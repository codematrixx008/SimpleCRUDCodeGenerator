import { useBsMessages } from '../../localization/BsMessagesProvider';
import type { ComponentProps, ReactNode } from 'react';
import BsSpinner from '../../components/controls/basecontrol/BsSpinner';
import './BsPageStatus.css';

type SpinnerOptions = Pick<ComponentProps<typeof BsSpinner>, 'size' | 'strokeWidth' | 'color'>;

export interface BsPageStatusProps {
  kind?: 'loading' | 'error' | 'empty';
  children?: ReactNode;
  onRetry?: () => void;
  /** Optional visual tuning; existing consumers retain their 16px status spinner. */
  spinnerProps?: SpinnerOptions;
}

/** Status presentation only. The caller still owns fetching, error state and retry. */
export function BsPageStatus({ kind = 'loading', children, onRetry, spinnerProps }: BsPageStatusProps) {
  const uiText = useBsMessages();
  const message = children ?? (kind === 'loading' ? 'Loading records…' : kind === 'error'
    ? 'Unable to load records.' : 'No records found.');

  return <div className={`bs-page-status bs-page-status--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
    {kind === 'loading' && <span className="bs-page-status__spinner" aria-hidden="true">
      <BsSpinner size={16} strokeWidth={2} color="var(--bs-page-status-accent, #338bc7)" {...spinnerProps} />
    </span>}
    <span>{message}</span>
    {kind === 'error' && onRetry && <button type="button" className="bs-page-status__retry" onClick={onRetry}>{uiText("Retry", "Retry")}</button>}
  </div>;
}
