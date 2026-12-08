/** Portable, application-independent metadata for ID-based parent/child navigation. */
export type BsTabId = string | number;
export type BsTabKind = 'list' | 'details' | 'custom';
export type BsTabAccess = { view?: boolean; enabled?: boolean };
export interface BsLeafTab {
  id: BsTabId;
  label: string;
  labelKey?: string;
  kind?: BsTabKind;
  componentId?: string;
  access?: BsTabAccess;
  disabled?: boolean;
  closable?: boolean;
}
export interface BsParentTab {
  id: BsTabId;
  label: string;
  labelKey?: string;
  children: BsLeafTab[];
  defaultChildId?: BsTabId;
  access?: BsTabAccess;
  disabled?: boolean;
  mode?: 'parent-child' | 'leaf-only';
}
export type BsTabSelection = { parentId: BsTabId; childId: BsTabId };
const visible = (access?: BsTabAccess) => access?.view !== false;
export function getVisibleTabs(parents: readonly BsParentTab[]): BsParentTab[] {
  return parents.filter(p => visible(p.access)).map(p => ({...p, children: p.children.filter(c => visible(c.access))}));
}
export function validateBsTabRegistry(parents: readonly BsParentTab[]): void {
  const all = new Set<BsTabId>();
  for (const parent of parents) {
    if (all.has(parent.id)) throw Error(`Duplicate tab ID: ${String(parent.id)}`);
    all.add(parent.id);
    if (parent.defaultChildId !== undefined && !parent.children.some(child => child.id === parent.defaultChildId))
      throw Error(`Invalid default child ID on tab ${String(parent.id)}: ${String(parent.defaultChildId)}`);
    for (const child of parent.children) {
      if (all.has(child.id)) throw Error(`Duplicate tab ID: ${String(child.id)}`);
      all.add(child.id);
      if (!child.label.trim()) throw Error(`Missing label on tab ${String(child.id)}`);
    }
  }
}
export function firstAvailableChild(parent: BsParentTab): BsLeafTab | undefined {
  return parent.children.find(c => visible(c.access) && c.access?.enabled !== false && !c.disabled);
}
/** Stable configured default, with an available sibling fallback for disabled/hidden defaults. */
export function defaultAvailableChild(parent: BsParentTab): BsLeafTab | undefined {
  const child = parent.children.find(item => item.id === parent.defaultChildId);
  return child && visible(child.access) && child.access?.enabled !== false && !child.disabled
    ? child : firstAvailableChild(parent);
}
export function findTabSelection(parents: readonly BsParentTab[], childId: BsTabId): BsTabSelection | null {
  for (const parent of parents) {
    if (parent.children.some(c => c.id === childId)) return {parentId: parent.id, childId};
  }
  return null;
}
export function canActivateTab(parents: readonly BsParentTab[], target: BsTabSelection): boolean {
  const parent = parents.find(p => p.id === target.parentId);
  if (!parent || parent.disabled || !visible(parent.access) || parent.access?.enabled === false) return false;
  const child = parent.children.find(c => c.id === target.childId);
  return !!child && !child.disabled && visible(child.access) && child.access?.enabled !== false;
}

/** Adapter for the earlier numeric BsNestedTab model; optional, no app dependencies. */
export function toBsNestedModel(parents: readonly BsParentTab[]) {
  return getVisibleTabs(parents).map(parent => ({
    key: parent.id, name: parent.label, text: parent.label,
    disabled: parent.disabled || parent.access?.enabled === false,
    children: parent.children.map(child => ({
      key: child.id, name: child.label, text: child.label,
      disabled: child.disabled || child.access?.enabled === false,
      componentId: child.componentId, kind: child.kind, closable: child.closable,
    })),
  }));
}
