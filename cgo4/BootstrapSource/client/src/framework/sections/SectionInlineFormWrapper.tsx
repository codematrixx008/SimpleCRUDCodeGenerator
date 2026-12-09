import type { ReactNode } from 'react';
import './SectionInlineFormWrapper.css';

export function SectionInlineFormWrapper({ children }: { children: ReactNode }) {
  return <div className="bs-section-inline-form-wrapper">{children}</div>;
}
