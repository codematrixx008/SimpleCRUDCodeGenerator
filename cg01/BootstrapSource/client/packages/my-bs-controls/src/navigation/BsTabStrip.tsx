import type { ReactNode } from 'react';
import { useBsMessages } from '../localization/BsMessagesProvider';
import { useBsTabOverflow } from './useBsTabOverflow';
import './BsTabStrip.css';
/** Portable presentation-only overflow tab row. No selection or record state. */
export interface BsTabStripProps {
  children: ReactNode;
  variant: 'primary' | 'secondary';
  label: string;
}
function Arrow({ direction }: {direction: 'left' | 'right'}) {
  return <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={direction === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'}/>
  </svg>;
}
export function BsTabStrip({ children, variant, label }: BsTabStripProps) {
  const text = useBsMessages();
  const { rootRef, viewportRef, position, measure, shift } = useBsTabOverflow(children);
  return <div ref={rootRef} className={`so-tab-overflow app-tab-overflow so-tab-overflow--${variant} app-tab-overflow--${variant}`} data-tab-overflow={position.overflow}>
    <div ref={viewportRef} className={variant === 'primary' ? 'primary-tabs' : 'secondary-tabs'} role="tablist"
      aria-label={label} onScroll={measure}>{children}</div>
    {position.overflow && <div className="so-tab-overflow-controls app-tab-overflow-controls" role="group" aria-label={text('TabScrollControls', '{{label}} scroll controls', { label })}>
      <button type="button" aria-label={text('ScrollTabStripLeft', 'Scroll {{label}} left', { label })} title={text('ScrollTabsLeft', 'Scroll tabs left')}
        disabled={!position.left} onClick={() => shift(-1)}><Arrow direction="left"/></button>
      <button type="button" aria-label={text('ScrollTabStripRight', 'Scroll {{label}} right', { label })} title={text('ScrollTabsRight', 'Scroll tabs right')}
        disabled={!position.right} onClick={() => shift(1)}><Arrow direction="right"/></button>
    </div>}
  </div>;
}
