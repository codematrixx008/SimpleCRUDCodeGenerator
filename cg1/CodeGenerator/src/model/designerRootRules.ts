import type { PageNode, RootKind } from '../types/model';

export const ROOT_KINDS = ['Page', 'Popup', 'Component', 'Drawer'] as const;
export function isRootKind(value: unknown): value is RootKind {
  return ROOT_KINDS.some((kind) => kind === value);
}
export function effectiveRootKind(page: PageNode): RootKind | null {
  return page.rootKind === undefined ? 'Page' : page.rootKind;
}
export function hasDirectSections(page: PageNode | null | undefined): boolean {
  return !!page && !!effectiveRootKind(page) && effectiveRootKind(page) !== 'Page' && !page.tabControl && !page.tabs.length;
}

export function presentationDefaults(page: PageNode): import('../types/model').PresentationSettings | undefined {
  const kind = effectiveRootKind(page);
  if (kind !== 'Popup' && kind !== 'Drawer') return page.presentation;
  return { Width: 800, Height: 'Auto', Position: kind === 'Drawer' ? 'Right' : 'Center',
    ShowHeader: true, ShowFooter: true, ShowCloseButton: true, CloseOnEscape: true,
    CloseOnOutsideClick: false, ...page.presentation };
}
