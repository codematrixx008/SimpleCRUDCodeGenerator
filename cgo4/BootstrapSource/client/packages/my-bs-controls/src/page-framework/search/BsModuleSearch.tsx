import { createContext, useCallback, useContext, useMemo, useState, type ComponentType, type ReactNode } from 'react';

/** Criteria are serializable. A module owns its field schema, matching and persistence. */
export type BsSearchCriteria = Record<string, string>;
export interface BsSearchResult { totalCount: number; ids: string[] }
export interface BsAppliedSearch { criteria: BsSearchCriteria; totalCount: number; appliedAt: number }
export interface BsSearchFormProps {
  value: BsSearchCriteria;
  onChange: (next: BsSearchCriteria) => void;
  disabled?: boolean;
}
export interface BsModuleSearchDefinition {
  title: string;
  initialCriteria: BsSearchCriteria;
  loadForm: () => Promise<{ default: ComponentType<BsSearchFormProps> }>;
}
interface BsModuleSearchContext {
  applied: Record<string, BsAppliedSearch>;
  activeKey: string | null;
  open: (key: string) => void;
  close: () => void;
  apply: (key: string, criteria: BsSearchCriteria, result: BsSearchResult) => void;
  clear: (key: string) => void;
}
const Context = createContext<BsModuleSearchContext | null>(null);
/** Provider must mount ABOVE page container, so changing tabs cannot clear applied searches. */
export function BsModuleSearchProvider({ children }: { children: ReactNode }) {
  const [applied, setApplied] = useState<Record<string, BsAppliedSearch>>({});
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const open = useCallback((key: string) => setActiveKey(key), []);
  const close = useCallback(() => setActiveKey(null), []);
  const apply = useCallback((key: string, criteria: BsSearchCriteria, result: BsSearchResult) => {
    setApplied(previous => ({ ...previous, [key]: { criteria: { ...criteria }, totalCount: result.totalCount, appliedAt: Date.now() } }));
  }, []);
  const clear = useCallback((key: string) => setApplied(previous => {
    if (!(key in previous)) return previous;
    const next = { ...previous }; delete next[key]; return next;
  }), []);
  const value = useMemo(() => ({ applied, activeKey, open, close, apply, clear }), [applied, activeKey, open, close, apply, clear]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useBsModuleSearch() {
  const value = useContext(Context);
  if (!value) throw new Error('Mount BsModuleSearchProvider above the page container.');
  return value;
}
/** Identity includes list leaf, data scope and required owner context. Never share owner-scoped filters. */
export function bsSearchScope(moduleId: string | number, listPageId: string | number, dataScope: string, ownerId = '') {
  return JSON.stringify([String(moduleId), String(listPageId), dataScope, ownerId]);
}
/** Search conditions are distinct from user column filters. Clear Search never clears column filters. */
export function bsHasSearchCriteria(criteria: BsSearchCriteria) {
  return Object.values(criteria).some(value => value.trim() !== '' && value !== 'All');
}
