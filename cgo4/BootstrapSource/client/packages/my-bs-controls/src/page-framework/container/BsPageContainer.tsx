import { useState, type ComponentType, type ReactNode, type ErrorInfo } from 'react';
import type { BsParentTab, BsTabId } from '../../navigation/registry';
import { BsPageTabs } from './BsPageTabs';
import { BsPageHost } from './BsPageHost';
import { BsPageShell, type BsPageShellProps } from './BsPageShell';
import type { BsPageContextValue } from '../runtime/BsPageRuntime';

export interface BsPageContainerProps extends Omit<BsPageShellProps, 'children' | 'pageId' | 'layoutId'> {
  /** @deprecated Optional legacy visual-layout mapping; numeric page/tab identity is independent. */
  metadataLayoutIds?: {
    pages: Readonly<Partial<Record<number, number>>>;
    tabs: Readonly<Partial<Record<number, number>>>;
  };
  /** The leaf's resolved page identity, provided by the module registry. */
  context: BsPageContextValue;
  /** Application registry adapter; can resolve a lazy component. */
  resolvePage: (componentId: string) => ComponentType;
  childTabs?: ReactNode;
  panelClassName?: string;
  panelLabel?: string;
  panelKey?: string | number;
  panelTabIndex?: number;
  fallback?: ReactNode;
  onPageRetry?: (componentId: string) => void;
  onPageError?: (error: Error, info: ErrorInfo) => void;
  children?: ReactNode;
  /** Optional registry-driven tabs: no custom ParentTabNavigation/ChildTabNavigation required. */
  navigation?: {
    modules: readonly BsParentTab[];
    parentId: BsTabId;
    childId: BsTabId;
    onParentSelect: (id: BsTabId) => void;
    onChildSelect: (id: BsTabId) => void;
    /** Useful for explicitly single-page modules. */
    showChildren?: boolean;
  };
}
/** Single public page composition entry: shell + tabs + lazy leaf + context. */
export function BsPageContainer({ context, resolvePage, childTabs, panelClassName = 'tab-content-panel',
  panelLabel, panelKey, panelTabIndex, fallback, children, navigation, metadataLayoutIds, onPageError, onPageRetry, ...shell }: BsPageContainerProps) {
  const [retryKey, setRetryKey] = useState(0);
  const retry = () => { onPageRetry?.(context.componentId); setRetryKey(value => value + 1); };
  const Component = resolvePage(context.componentId);
  const page = <BsPageHost context={context} component={Component} fallback={fallback} onError={onPageError} onRetry={retry} retryKey={retryKey}/>;
  const pageId = typeof context.parentId === 'number' ? context.parentId : undefined;
  const tabId = typeof context.childId === 'number' ? context.childId : undefined;
  const parent = navigation?.modules.find(module => module.id === navigation.parentId);
  const showChildTabs = navigation && (navigation.showChildren ?? Boolean(parent && parent.children.length > 1));
  const tabs = childTabs ?? (showChildTabs && navigation ? <BsPageTabs
    modules={navigation.modules} level="child" parentId={navigation.parentId}
    childId={navigation.childId} layoutIds={metadataLayoutIds?.tabs} onSelect={navigation.onChildSelect} /> : null);
  const parentTabs = shell.parentTabs ?? (navigation ? <BsPageTabs
    modules={navigation.modules} level="parent" parentId={navigation.parentId}
    layoutIds={metadataLayoutIds?.pages} onSelect={navigation.onParentSelect} /> : undefined);
  return <BsPageShell {...shell} parentTabs={parentTabs}
    pageId={pageId} layoutId={pageId === undefined ? undefined : metadataLayoutIds?.pages[pageId]}>
    {tabs}
    <div className={`bs-page-panel ${panelClassName}`} key={panelKey ?? context.childId}
      data-app-tab-id={tabId} data-app-layout-id={tabId === undefined ? undefined : metadataLayoutIds?.tabs[tabId]}
      role={tabs ? 'tabpanel' : undefined} aria-label={tabs ? panelLabel ?? context.pageLabel : undefined}
      tabIndex={tabs ? panelTabIndex : undefined}>{page}{children}</div>
  </BsPageShell>;
}
