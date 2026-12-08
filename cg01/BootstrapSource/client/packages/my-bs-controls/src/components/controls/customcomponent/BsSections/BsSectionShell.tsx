import { createContext, useContext, useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './BsSections.css';
import { BsSectionStatus, type BsSectionStatusState } from '../../../../page-framework/reliability/BsSectionStatus';

/** A stable, overridable set of DOM-class slots. */
export type BsSectionClassNames = Partial<Record<'root' | 'header' | 'body' | 'title' | 'toggle' | 'actions', string>>;

/** Whole-toolbar location. `outside` requires a consumer-owned DOM host. */
export type BsSectionToolbarPlacement = 'header' | 'inside' | 'outside' | 'none';

export interface BsSectionShellProps {
  title: ReactNode;
  /** Required for a non-text title when the visible header is hidden. */
  accessibleLabel?: string;
  children: ReactNode;
  sectionId?: string;
  /** Numeric application definition ID. The existing sectionId remains the DOM/toolbar key. */
  appSectionId?: number;
  /** @deprecated Optional legacy visual-layout identity; not required for application resource identity. */
  layoutId?: number;
  /** Replaces the title area; useful for a grid toolbar that already renders the title. */
  header?: ReactNode;
  /** Actions live beside (not inside) the toggle button. */
  actions?: ReactNode;
  /** Entire existing toolbar; not individual button recreation. */
  toolbar?: ReactNode;
  /** Default preserves the existing header placement. No automatic relocation. */
  toolbarPlacement?: BsSectionToolbarPlacement;
  /** Consumer-owned DOM element for the complete toolbar when placement is outside. */
  toolbarOutsideTarget?: Element | null;
  /** Receives an explicit warning when outside placement has no mounted host. */
  onToolbarHostMissing?: (sectionId?: string) => void;
  /** Pure presentation; status semantics belong to the owning form/grid lifecycle. */
  status?: BsSectionStatusState | null;
  /** Hides the header and forces the body expanded and effectively non-collapsible. */
  hideHeader?: boolean;
  collapsible?: boolean;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Preserves input/grid state when collapsed; true by default. */
  keepMounted?: boolean;
  disabled?: boolean;
  className?: string;
  classNames?: BsSectionClassNames;
  headerClassName?: string;
  bodyClassName?: string;
  /** Alias for styling the panel content without an extra wrapper. */
  contentClassName?: string;
  style?: CSSProperties;
  headerStyle?: CSSProperties;
  bodyStyle?: CSSProperties;
  contentStyle?: CSSProperties;
  /** Library-level modifier, independent of domain modules. */
  variant?: 'default' | 'form' | 'list';
}

// Existing presentation scope also exposes visibility to opt-in consumers. No application data dependency.
const SectionActiveContext = createContext(true);
export function useBsSectionActive() { return useContext(SectionActiveContext); }

const join = (...classes: Array<string | undefined | false>) => classes.filter(Boolean).join(' ');

export function BsSectionShell({ title, accessibleLabel, children, sectionId, appSectionId, layoutId, header, actions, toolbar, toolbarPlacement = 'header', toolbarOutsideTarget, onToolbarHostMissing, status,
  collapsible = false, hideHeader = false, defaultOpen = true, open, onOpenChange, keepMounted = true,
  disabled = false, className, classNames, headerClassName, bodyClassName, contentClassName,
  style, headerStyle, bodyStyle, contentStyle, variant = 'default',
}: BsSectionShellProps) {
  const parentActive = useBsSectionActive();
  const generatedId = useId();
  const panelId = `${generatedId}-panel`;
  const titleId = `${generatedId}-title`;
  const titleText = typeof title === 'string' ? title : accessibleLabel;
  const toolbarInHeader = toolbarPlacement === 'header' ? toolbar : null;
  const toolbarInside = toolbarPlacement === 'inside' ? toolbar : null;
  const toolbarOutside = toolbarPlacement === 'outside' && toolbarOutsideTarget ? toolbar : null;
  const missingOutsideHost = toolbarPlacement === 'outside' && Boolean(toolbar) && !toolbarOutsideTarget;
  useEffect(() => { if (missingOutsideHost) onToolbarHostMissing?.(sectionId); }, [missingOutsideHost, onToolbarHostMissing, sectionId]);
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const expanded = hideHeader || !collapsible || (open ?? internalOpen);
  const [everOpened, setEverOpened] = useState(defaultOpen || expanded);
  // Mount lazily on first expansion, then preserve dirty fields/selection by default.
  useEffect(() => { if (expanded) setEverOpened(true); }, [expanded]);
  const shouldRender = expanded || (keepMounted && everOpened);
  const toggle = () => {
    if (hideHeader || !collapsible || disabled) return;
    const next = !expanded;
    if (next) setEverOpened(true);
    if (open === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  return (
    <section id={sectionId} data-section-id={sectionId} data-bs-section={variant}
      data-app-section-id={appSectionId} data-app-layout-id={layoutId}
      className={join('bs-section', `bs-section--${variant}`, className, classNames?.root)} style={style}
      aria-label={accessibleLabel ?? (typeof title === 'string' ? title : undefined)} aria-labelledby={accessibleLabel || typeof title === 'string' || hideHeader || header || toolbarInHeader ? undefined : titleId}>
      {!hideHeader && <div className={join('bs-section__header', headerClassName, classNames?.header)} style={headerStyle}>
        {collapsible && <button type="button" className={join('bs-section__toggle', !header && !toolbarInHeader && 'bs-section__toggle--with-title', classNames?.toggle)}
          onClick={toggle} disabled={disabled} aria-expanded={expanded}
          aria-controls={shouldRender ? panelId : undefined} aria-label={`Toggle ${titleText ?? 'section'}`} title={titleText}>
          <svg className={join('bs-section__chevron', expanded && 'bs-section__chevron--open')}
            width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 18 6-6-6-6" />
          </svg>
          {!header && !toolbarInHeader && <strong id={titleId} title={titleText} className={join('bs-section__title', classNames?.title)}>{title}</strong>}
        </button>}
        {(header || toolbarInHeader || !collapsible) && <div className="bs-section__heading-content">
          {header ?? toolbarInHeader ?? <strong id={titleId} title={titleText} className={join('bs-section__title', classNames?.title)}>{title}</strong>}
        </div>}
        {status && <BsSectionStatus status={status} />}
        {actions && <div className={join('bs-section__actions', classNames?.actions)}>{actions}</div>}
      </div>}
      {shouldRender && <div id={panelId} hidden={!expanded} aria-hidden={!expanded}
        className={join('bs-section__body', bodyClassName, contentClassName, classNames?.body)}
        style={{ ...bodyStyle, ...contentStyle }}>
        {hideHeader && status && <div className="bs-section__headerless-status" role="group" aria-label="Section status">
          <BsSectionStatus status={status} />
        </div>}
        {toolbarInside && <div className="bs-section__toolbar bs-section__toolbar--inside">{toolbarInside}</div>}
        {missingOutsideHost && <span className="bs-section__toolbar-host-warning" role="status">Toolbar host unavailable</span>}
        <SectionActiveContext.Provider value={parentActive && expanded}>{children}</SectionActiveContext.Provider>
      </div>}
      {toolbarOutside && createPortal(<div className="bs-section__toolbar bs-section__toolbar--outside" data-section-toolbar-for={sectionId}>{toolbarOutside}</div>, toolbarOutsideTarget!)}
    </section>
  );
}
