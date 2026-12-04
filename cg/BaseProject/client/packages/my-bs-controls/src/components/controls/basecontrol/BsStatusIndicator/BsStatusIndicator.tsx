import clsx from 'clsx';
import type { BsControlType } from '../../shared/BsControlType';
import './BsStatusIndicator.css';

export interface BsStatusIndicatorProps {
  controlType?: Extract<BsControlType, 'STS'>;
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
  className?: string;
}

export function BsStatusIndicator({ label, tone = 'neutral', className }: BsStatusIndicatorProps) {
  return <span className={clsx('bs-status-indicator', `bs-status-indicator-${tone}`, className)}>{label}</span>;
}
