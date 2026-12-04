import type { ReactNode } from 'react';

export interface BsTabPageProps {
  tabId: string;
  title: ReactNode;
  disabled?: boolean;
  /** When true, validate this page before the user leaves it. Defaults to false. */
  validateOnTabLeave?: boolean;
  /** Return true to permit leaving, false to remain. Supports asynchronous validation. */
  onValidateLeave?: () => boolean | Promise<boolean>;
  children?: ReactNode;
  className?: string;
}

/** Declarative page descriptor; BsTabControl owns its actual tabpanel DOM. */
export function BsTabPage(_props: BsTabPageProps) {
  return null;
}
