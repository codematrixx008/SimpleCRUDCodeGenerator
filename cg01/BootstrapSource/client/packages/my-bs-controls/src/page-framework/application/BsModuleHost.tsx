import type { BsParentTab, BsTabId } from '../../navigation';
import type { BsPageHeading } from '../runtime/BsPageRuntime';
import { BsPageContainer, type BsPageContainerProps } from '../container/BsPageContainer';

export interface BsHostedLeaf {
  id: BsTabId;
  componentId: string;
  label: string;
  kind?: 'list' | 'details' | 'custom';
  styleKey?: string;
  panelClassName?: string;
  layout?: 'list' | 'detail';
}
export interface BsHostedModule extends BsParentTab {
  key?: string;
  dataKey?: string;
  children: (BsParentTab['children'][number] & BsHostedLeaf)[];
  presentation?: {
    nestedTabs?: boolean;
    listClassName?: string;
    detailClassName?: string;
  };
}
export interface BsModuleHostProps extends Omit<BsPageContainerProps,
  'context' | 'navigation' | 'panelClassName' | 'panelLabel' | 'panelKey' | 'panelTabIndex' | 'childType' | 'childName'> {
  modules: readonly BsHostedModule[];
  scopeKey: string;
  parentId: BsTabId;
  childId: BsTabId;
  recordId?: string | null;
  contextIds?: Record<string, string>;
  headings: BsPageHeading[];
  onParentSelect: (id: BsTabId) => void;
  onChildSelect: (id: BsTabId) => void;
  /** Optional compatibility classes remain explicitly owned by the consuming application. */
  panelClassName?: string;
}

/** One public entry point for a registered module: resolves page metadata and tab layout.
 * No business module, repository, URL codec, or application CSS is imported here. */
export function BsModuleHost({ modules, scopeKey, parentId, childId,
  recordId, contextIds, headings, onParentSelect, onChildSelect,
  panelClassName, className, layout, ...shell }: BsModuleHostProps) {
  const parent = modules.find(module => module.id === parentId);
  if (!parent) throw new Error(`Unknown module ID: ${String(parentId)}`);
  const leaf = parent.children.find(child => child.id === childId);
  if (!leaf) throw new Error(`Unknown page ID: ${String(childId)} in ${String(parentId)}`);
  const nested = parent.presentation?.nestedTabs ?? parent.children.length > 1;
  const detail = leaf.kind !== 'list';
  return <BsPageContainer
    {...shell}
    layout={layout ?? leaf.layout ?? (detail ? 'detail' : 'list')}
    className={className ?? (detail ? parent.presentation?.detailClassName : parent.presentation?.listClassName) ?? 'bs-module-host'}
    resolvePage={shell.resolvePage}
    context={{
      scopeKey, componentId: leaf.componentId, parentId, childId,
      moduleKey: parent.key ?? parent.dataKey ?? parent.label, moduleLabel: parent.label,
      pageLabel: leaf.label, recordId: recordId ?? null, contextIds, headings,
    }}
    childType={nested ? (detail ? 'detail' : 'list') : undefined}
    childName={leaf.styleKey}
    navigation={{ modules, parentId, childId, showChildren: nested, onParentSelect, onChildSelect }}
    panelClassName={panelClassName ?? leaf.panelClassName ?? 'tab-content-panel'}
    panelLabel={`${leaf.label} tab content`}
    panelKey={childId}
    panelTabIndex={nested && detail ? 0 : undefined}
  />;
}
