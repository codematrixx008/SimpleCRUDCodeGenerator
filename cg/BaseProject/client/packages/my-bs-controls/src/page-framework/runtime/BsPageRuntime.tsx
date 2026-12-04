import type { BsPageAction } from '../toolbar/BsPageToolbar';
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  BsDirtyPageRegistry,
  type BsNavigationDecision,
  type BsPendingPage,
  type BsTabId,
} from '../../navigation';

export interface BsPageHeading {
  tab: string;
  value: string;
  recordId?: string;
}
export interface BsPageContextValue {
  scopeKey: string;
  componentId: string;
  parentId: BsTabId;
  childId: BsTabId;
  moduleKey: string;
  moduleLabel: string;
  pageLabel: string;
  recordId: string | null;
  contextIds?: Record<string, string>;
  headings: BsPageHeading[];
}
export interface BsRetainedDraft { pageScope: string; patch: object; baseline: unknown; dirty: boolean; saving: boolean }
interface Runtime {
  retainedDrafts: Map<string, BsRetainedDraft> | null;
  pendingPages: BsDirtyPageRegistry;
  pageActions: Record<string, BsPageAction[]>;
  registerPageActions: (key: string, actions: BsPageAction[]) => () => void;
  footers: Record<string, ReactNode>;
  publishFooter: (key: string, content: ReactNode) => () => void;
  headings: Record<string, BsPageHeading[]>;
  publish: (key: string, headings: BsPageHeading[]) => () => void;
  /** Page-authored JSX heading. Independent of the simple BsPageHeading[] fallback. */
  headingNodes: Record<string, ReactNode>;
  publishHeadingNode: (key: string, node: ReactNode) => () => void;
  prompt: { resolve: (decision: BsNavigationDecision) => void } | null;
  ask: () => Promise<BsNavigationDecision>;
  resolve: (decision: BsNavigationDecision) => void;
}
const RuntimeContext = createContext<Runtime | null>(null);
const PageContext = createContext<BsPageContextValue | null>(null);
export const BsPageContextProvider = PageContext.Provider;

/** Headless application lifecycle. Providers add no DOM or CSS. */
export function BsPageRuntimeProvider({ children, retainDrafts = false }: { children: ReactNode; retainDrafts?: boolean }) {
  const [drafts] = useState(() => new Map<string, BsRetainedDraft>());
  const retainedDrafts = retainDrafts ? drafts : null;
  const [pendingPages] = useState(() => new BsDirtyPageRegistry());
  const [footers, setFooters] = useState<Record<string, ReactNode>>({});
  const footerTokens = useRef(new Map<string, symbol>());
  const publishFooter = useCallback((key: string, content: ReactNode) => {
    const token = Symbol(key); footerTokens.current.set(key, token);
    setFooters(old => Object.is(old[key], content) ? old : { ...old, [key]: content });
    return () => {
      if (footerTokens.current.get(key) !== token) return;
      footerTokens.current.delete(key);
      setFooters(old => { if (!(key in old)) return old; const next = { ...old }; delete next[key]; return next; });
    };
  }, []);
  const [headings, setHeadings] = useState<Record<string, BsPageHeading[]>>({});
  const [headingNodes, setHeadingNodes] = useState<Record<string, ReactNode>>({});
  const headingNodeTokens = useRef(new Map<string, symbol>());
  const publishHeadingNode = useCallback((key: string, node: ReactNode) => {
    const token = Symbol(key);
    headingNodeTokens.current.set(key, token);
    setHeadingNodes(old => Object.is(old[key], node) ? old : { ...old, [key]: node });
    return () => {
      if (headingNodeTokens.current.get(key) !== token) return;
      headingNodeTokens.current.delete(key);
      setHeadingNodes(old => {
        if (!(key in old)) return old;
        const next = { ...old };
        delete next[key];
        return next;
      });
    };
  }, []);
  const [pageActions, setPageActions] = useState<Record<string, BsPageAction[]>>({});
  const actionTokens = useRef(new Map<string, symbol>());
  const registerPageActions = useCallback((key: string, actions: BsPageAction[]) => {
    const token = Symbol(key);
    actionTokens.current.set(key, token);
    setPageActions(old => ({ ...old, [key]: actions }));
    return () => {
      if (actionTokens.current.get(key) !== token) return;
      actionTokens.current.delete(key);
      setPageActions(old => {
        if (!(key in old)) return old;
        const next = { ...old }; delete next[key]; return next;
      });
    };
  }, []);

  const [prompt, setPrompt] = useState<Runtime['prompt']>(null);
  const registrations = useRef(new Map<string, symbol>());
  const pendingDecision = useRef<((choice: BsNavigationDecision) => void) | null>(null);
  const publish = useCallback((key: string, levels: BsPageHeading[]) => {
    const token = Symbol(key);
    registrations.current.set(key, token);
    setHeadings((old) =>
      JSON.stringify(old[key]) === JSON.stringify(levels) ? old : { ...old, [key]: levels },
    );
    return () => {
      if (registrations.current.get(key) !== token) return;
      registrations.current.delete(key);
      setHeadings((old) => {
        if (!(key in old)) return old;
        const next = { ...old };
        delete next[key];
        return next;
      });
    };
  }, []);
  const resolve = useCallback((choice: BsNavigationDecision) => {
    const done = pendingDecision.current;
    pendingDecision.current = null;
    setPrompt(null);
    done?.(choice);
  }, []);
  const ask = useCallback(
    () =>
      new Promise<BsNavigationDecision>((done) => {
        // A single application navigation gate owns this prompt.
        pendingDecision.current = done;
        setPrompt({ resolve: done });
      }),
    [],
  );
  useLayoutEffect(() => {
    if (!prompt) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        resolve('cancel');
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [prompt, resolve]);
  const value = useMemo(
    () => ({ retainedDrafts, pendingPages, headings, headingNodes, publishHeadingNode, footers, publishFooter, pageActions, registerPageActions, publish, prompt, ask, resolve }),
    [retainedDrafts, pendingPages, headings, headingNodes, publishHeadingNode, footers, publishFooter, pageActions, registerPageActions, publish, prompt, ask, resolve],
  );
  return <RuntimeContext.Provider value={value}>{children}</RuntimeContext.Provider>;
}
export function useBsPageRuntime() {
  const value = useContext(RuntimeContext);
  if (!value) throw new Error('PageRuntimeProvider is required.');
  return value;
}
export function useBsOptionalPageContext() {
  return useContext(PageContext);
}
export function useBsPageContext() {
  const value = useContext(PageContext);
  if (!value) throw new Error('EntityPageContextProvider is required.');
  return value;
}
/** Page-owned title, scoped to workspace + leaf + record identity. */
export function useBsPageHeader(levels?: BsPageHeading[]) {
  const page = useBsPageContext();
  const { publish } = useBsPageRuntime();
  const model = levels ?? page.headings;
  const signature = JSON.stringify(model);
  useLayoutEffect(
    () => publish(page.scopeKey, JSON.parse(signature) as BsPageHeading[]),
    [publish, page.scopeKey, signature],
  );
}
/** Register an arbitrary React heading node from the active page.
 *
 * Provide the dynamic values as dependencies (same pattern as useBsPageFooter).
 * Without memoization a fresh JSX object on every render could create a
 * runtime-context render loop. `null` deliberately falls back to BsPageHeading[].
 *
 * Example: useBsPageHeadingNode(<h1>Contact : {name}</h1>, [name]);
 * Nested pages can supply any JSX tree, not just predefined heading levels.
 */
export function useBsPageHeadingNode(node: ReactNode, dependencies: readonly unknown[]) {
  const page = useBsPageContext();
  const { publishHeadingNode } = useBsPageRuntime();
  const content = useMemo(() => node, dependencies);
  useLayoutEffect(
    () => publishHeadingNode(page.scopeKey, content),
    [publishHeadingNode, page.scopeKey, content],
  );
}

export function useBsPendingPage(key: string, handlers: BsPendingPage, overlay = false) {
  const { pendingPages } = useBsPageRuntime();
  const latest = useRef(handlers);
  latest.current = handlers;
  useLayoutEffect(() => {
    const proxy: BsPendingPage = {
      isDirty: () => latest.current.isDirty(),
      save: () => latest.current.save(),
      discard: () => latest.current.discard(),
    };
    return overlay ? pendingPages.registerOverlay(key, proxy) : pendingPages.register(key, proxy);
  }, [pendingPages, key, overlay]);
}

/** Legacy names are aliases of the *same* shared context and lifecycle. */
export { BsPageRuntimeProvider as PageRuntimeProvider, BsPageContextProvider as EntityPageContextProvider,
  useBsPageRuntime as usePageRuntime, useBsPageContext as usePageContext,
  useBsOptionalPageContext as useOptionalPageContext, useBsPageHeader as usePageHeader,
  useBsPageHeadingNode as usePageHeadingNode,
  useBsPendingPage as usePendingPage };

/** Leaf-owned toolbar actions, scoped to current page, without modifying app controllers.
 * Callback closures always use the current render; stable actions never accumulate. */
export function useBsPageActions(actions: readonly BsPageAction[]) {
  const page = useBsPageContext();
  const { registerPageActions } = useBsPageRuntime();
  const latest = useRef(actions);
  latest.current = actions;
  const signature = JSON.stringify(actions.map(({
    id, label, labelKey, title, ariaLabel, disabled, visible, hidden, className,
    quickOrder, danger, active, expanded, controls,
  }) => ({
    id, label, labelKey, title, ariaLabel, disabled, visible, hidden, className,
    quickOrder, danger, active, expanded, controls,
  })));
  // Icons are components (not JSON); only re-register when their references change.
  const previousIcons = useRef(actions.map(action => action.icon));
  const iconVersion = useRef(0);
  const icons = actions.map(action => action.icon);
  if (icons.length !== previousIcons.current.length ||
      icons.some((icon, index) => icon !== previousIcons.current[index])) {
    iconVersion.current += 1;
    previousIcons.current = icons;
  }
  useLayoutEffect(() => {
    const proxy = latest.current.map(item => ({ ...item,
      onClick: () => latest.current.find(action => action.id === item.id)?.onClick(),
    }));
    return registerPageActions(page.scopeKey, proxy);
  }, [page.scopeKey, registerPageActions, signature, iconVersion.current]);
}

/** Page-owned footer. Like useMemo, include every dynamic value in dependencies. */
export function useBsPageFooter(render: () => ReactNode, dependencies: readonly unknown[] = []) {
  const page = useBsPageContext();
  const { publishFooter } = useBsPageRuntime();
  const content = useMemo(render, dependencies);
  useLayoutEffect(() => publishFooter(page.scopeKey, content), [publishFooter, page.scopeKey, content]);
}

/** Optional in-memory drafts. Provider lifetime isolates accounts; never serialized. */
export function useBsRetainedDraftStore() { return useContext(RuntimeContext)?.retainedDrafts ?? null; }
