import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';

/** Application-agnostic chrome. The consuming product owns its header, sidebar and CSS theme. */
export interface BsApplicationHostProps {
  header: ReactNode;
  sidebar: ReactNode;
  page: ReactNode;
  toast?: ReactNode;
  overlays?: ReactNode;
  notice?: ReactNode;
  className?: string;
  style?: CSSProperties;
  inactive?: boolean;
  /** Product-specific selectors (including legacy form-layout tokens) remain outside the library. */
  attributes?: Record<string, string>;
}

export function BsApplicationHost({
  header, sidebar, page, toast, overlays, notice,
  className = 'bs-application-host', style, inactive = false, attributes,
}: BsApplicationHostProps) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // React 18 and 19 represent this boolean attribute differently in JSX.
    host.current?.toggleAttribute('inert', inactive);
  }, [inactive, attributes?.inert]);
  return <div ref={host} className={className} style={style} {...attributes}>
    {header}
    {sidebar}
    {page}
    {toast}
    {overlays}
    {notice}
  </div>;
}
