import {
  Children, isValidElement, useId, useLayoutEffect, useRef, useState,
  type CSSProperties, type KeyboardEvent, type ReactElement, type ReactNode,
} from 'react';
import { BsTabStrip } from '../../../../navigation/BsTabStrip';
import { BsTabPage, type BsTabPageProps } from './BsTabPage';
import './BsTabControl.css';

export type BsTabAppearance = 'bootstrap' | 'winforms' | 'office';

export interface BsTabControlProps {
  children: ReactNode;
  appearance?: BsTabAppearance;
  /** Authoritative controlled selection. User requests go through the page leave guard. */
  activeTabId?: string;
  defaultActiveTabId?: string;
  /** Called only after a user selection request is allowed. */
  onTabChange?: (tabId: string) => void;
  keepMounted?: boolean;
  label?: string;
  className?: string;
  style?: CSSProperties;
}

export function BsTabControl({
  children, appearance = 'bootstrap', activeTabId, defaultActiveTabId,
  onTabChange, keepMounted = true, label = 'Tabs', className, style,
}: BsTabControlProps) {
  const id = useId();
  const [localId, setLocalId] = useState(defaultActiveTabId);
  const [focusedId, setFocusedId] = useState<string>();

  const pages = Children.toArray(children).filter(
    (node): node is ReactElement<BsTabPageProps> => isValidElement(node) && node.type === BsTabPage,
  );
  const unique = new Set<string>();
  const valid = pages.filter(({ props: { tabId } }) => {
    if (typeof tabId !== 'string' || !tabId.trim() || /\s/.test(tabId) || unique.has(tabId)) return false;
    unique.add(tabId);
    return true;
  });
  const enabledIds = valid.filter(page => !page.props.disabled).map(page => page.props.tabId);
  const requested = activeTabId ?? localId;
  const selectedId = requested !== undefined && enabledIds.includes(requested) ? requested : enabledIds[0];
  const tabStop = focusedId !== undefined && enabledIds.includes(focusedId) ? focusedId : selectedId;
  const availability = JSON.stringify([...enabledIds].sort());
  const leavePending = useRef<symbol | undefined>(undefined);
  const changeHandler = useRef(onTabChange);

  useLayoutEffect(() => { changeHandler.current = onTabChange; }, [onTabChange]);
  useLayoutEffect(() => {
    // A committed change in selection/availability or an unmount invalidates pending requests.
    return () => { leavePending.current = undefined; };
  }, [activeTabId, selectedId, availability]);
  useLayoutEffect(() => {
    if (activeTabId === undefined && localId !== selectedId) setLocalId(selectedId);
  }, [activeTabId, localId, selectedId]);

  const tabId = (key: string) => `${id}-tab-${key}`;
  const panelId = (key: string) => `${id}-panel-${key}`;

  const select = async (key: string) => {
    if (leavePending.current || key === selectedId || !enabledIds.includes(key)) return;
    const current = valid.find(page => page.props.tabId === selectedId);
    if (current?.props.validateOnTabLeave) {
      if (!current.props.onValidateLeave) return;
      const request = Symbol();
      leavePending.current = request;
      try {
        const allowed = await current.props.onValidateLeave();
        if (allowed !== true || leavePending.current !== request) return;
      } catch {
        // Validation callbacks own displaying their errors. A rejection blocks navigation.
        return;
      } finally {
        if (leavePending.current === request) leavePending.current = undefined;
      }
    }
    if (activeTabId === undefined) setLocalId(key);
    changeHandler.current?.(key);
  };

  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>, key: string) => {
    const index = enabledIds.indexOf(key);
    const last = enabledIds.length - 1;
    let next: number;
    switch (event.key) {
      case 'Home': next = 0; break;
      case 'End': next = last; break;
      case 'ArrowLeft': next = index === 0 ? last : index - 1; break;
      case 'ArrowRight': next = index === last ? 0 : index + 1; break;
      default: return;
    }
    event.preventDefault();
    event.currentTarget.ownerDocument.getElementById(tabId(enabledIds[next]))?.focus();
  };

  return (
    <div className={`bs-tab-control bs-tab-control--${appearance} ${className ?? ''}`}
      style={style} data-bs-tab-appearance={appearance}>
      <BsTabStrip variant="secondary" label={label}>
        {valid.map(page => {
          const key = page.props.tabId;
          return (
            <button key={key} type="button" role="tab" id={tabId(key)}
              className="bs-tab-control__tab"
              aria-controls={keepMounted || selectedId === key ? panelId(key) : undefined}
              aria-selected={selectedId === key} tabIndex={tabStop === key ? 0 : -1}
              disabled={page.props.disabled}
              onFocus={() => setFocusedId(key)}
              onBlur={event => {
                if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) setFocusedId(undefined);
              }}
              onKeyDown={event => moveFocus(event, key)}
              onClick={() => select(key)}>
              {page.props.title}
            </button>
          );
        })}
      </BsTabStrip>
      <div className="bs-tab-control__panels">
        {valid.map(page => {
          const key = page.props.tabId;
          const active = key === selectedId;
          if (!keepMounted && !active) return null;
          return (
            <div key={key} role="tabpanel" id={panelId(key)}
              aria-labelledby={tabId(key)} hidden={!active}
              tabIndex={active ? 0 : -1}
              className={`bs-tab-control__panel ${page.props.className ?? ''}`}>
              {page.props.children}
            </div>
          );
        })}
      </div>
    </div>
  );
}
