import type { ReactNode, Ref, CSSProperties } from 'react';
import './BsPageShell.css';
export interface BsPageShellProps {
  className?: string;
  pageId?: number;
  /** @deprecated Optional legacy visual-layout identity; not required for application resource identity. */
  layoutId?: number;
  /** Content layout is independent of the navigation tab's kind (e.g. a report Detail contains a list). */
  layout?: 'list' | 'detail';
  childType?: 'list' | 'detail';
  childName?: string;
  headingRef?: Ref<HTMLDivElement>;
  heading?: ReactNode;
  toolbar?: ReactNode;
  parentTabs?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  classNames?: Partial<Record<'heading' | 'tabs' | 'workArea', string>>;
  style?: CSSProperties;
}
/** Stable, module-neutral layout slots; application colors and geometry use CSS tokens. */
export function BsPageShell({ className = 'main-area', layout, childType, childName, pageId, layoutId,
  headingRef, heading, toolbar, parentTabs, children, footer, classNames, style }: BsPageShellProps) {
  return <main className={`bs-page ${className}`} data-page-layout={layout} data-child-tab-type={childType} data-page-sub-tab={childName}
    data-app-page-id={pageId} data-app-layout-id={layoutId} style={style}>
    <div className={classNames?.heading ?? 'bs-page-heading'} ref={headingRef}>{heading}{toolbar}</div>
    <div className={classNames?.tabs ?? 'bs-page-tab-layout'}>
      {parentTabs}
      <div className={classNames?.workArea ?? 'bs-page-work-area'} data-child-tab-type={childType}>{children}</div>
    </div>
    {footer}
  </main>;
}
