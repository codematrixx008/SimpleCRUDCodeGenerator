import type { BsNotify } from 'my-bs-controls';
import { useEffect, useRef } from 'react';
import { initialNavigationAddress } from './accountNavigationStorage';
import { attachDirtyBeforeUnload } from 'my-bs-controls/navigation/core';
import { useAppDispatch, useAppSelector, useAppStore } from '../state/hooks';
import { commitApproved } from '../state/store';
import type { AppNavigationState } from './appNavigation';
import { useBsPageRuntime } from 'my-bs-controls';
import {
  useBsGuardedNavigation,
  type BsWorkspaceNavigationTarget,
} from 'my-bs-controls';
import { useAppUrlNavigation } from './router/useAppUrlNavigation';
import type { AppRouteResolution } from './router/resolveAppRoute';

interface Options {
  activePageKey: string;
  inspect?: (
    pathname: string,
    search: string,
  ) => { ok: true; navigation: AppNavigationState } | { ok: false; error: unknown };
  scopeKey: (navigation: AppNavigationState) => string;
  closeTransient: () => void;
  notify: BsNotify;
  canNavigate: (target: BsWorkspaceNavigationTarget) => boolean;
  preload: (target: BsWorkspaceNavigationTarget) => Promise<unknown>;
  resolve: (
    pathname: string,
    search: string,
    signal: AbortSignal,
  ) => Promise<AppRouteResolution>;
}
/** One URL/dirty gate. The registered module supplies record/data decisions. No domain commands here. */
export function useAppNavigation(options: Options) {
  const runtime = useBsPageRuntime();
  const initialAddress = useRef(initialNavigationAddress);
  const parking = useRef<string | null>(null);
  const closing = useRef(false), issuingClose = useRef(false);
  const closeTarget = useRef<string|null>(null), closeDiscards = useRef<ReadonlySet<string>>(new Set());
  const store = useAppStore();
  const dispatch = useAppDispatch();
  const context = useAppSelector((state) => state.dataContext);
  const closeAcceptedNavigation = () => {
    options.closeTransient();
    window.dispatchEvent(new Event('pts-navigation-accepted'));
  };
  const commit = (next: AppNavigationState) => {
    dispatch(commitApproved(next));
    closeAcceptedNavigation();
  };
  useEffect(
    () =>
      attachDirtyBeforeUnload(() => {
        const current = store.getState().navigation.current;
        return [...(runtime.retainedDrafts?.values() ?? [])].some(entry => entry.dirty || entry.saving) || runtime.pendingPages
          .getPending(options.scopeKey(current))
          .some((page) => page.isDirty());
      }, window),
    [store, runtime.pendingPages, options.scopeKey],
  );
  const gate = useBsGuardedNavigation({
    activeKey: () => options.activePageKey,
    canNavigate: options.canNavigate,
    preload: options.preload,
    commit: (target) => commit(target as AppNavigationState),
    onError: (error) => options.notify.error(`Unable to navigate: ${String(error)}`),
  });
  const urlNavigation = useAppUrlNavigation({
    scopeToken: JSON.stringify([context.source, context.baseUrl, context.scopeKey]),
    resolve: options.resolve,
    inspect: options.inspect,
    authorize: (target) => {
      if(closing.current && options.scopeKey(target as AppNavigationState)!==closeTarget.current)return Promise.resolve(false);
      const currentScope = options.scopeKey(store.getState().navigation.current);
      if(closing.current && closeDiscards.current.has(currentScope)) {
        const main=runtime.pendingPages.get(currentScope);
        const overlay=runtime.pendingPages.getPendingForScope(currentScope).some(p=>p!==main&&p.isDirty());
        if(!overlay && ![...(runtime.retainedDrafts?.values()??[])].some(e=>e.pageScope===currentScope&&e.saving))return Promise.resolve(true);
      }
      if (parking.current === currentScope && options.canNavigate(target)) {
        const pending = runtime.pendingPages.getPending(currentScope).filter(page => page.isDirty());
        const stored = [...(runtime.retainedDrafts?.values() ?? [])].filter(entry => entry.pageScope === currentScope && entry.dirty);
        if (!pending.length || pending.length === 1 && stored.length === 1 && !stored[0].saving) return Promise.resolve(true);
      }
      return gate.authorize(target, async () => undefined);
    },
    hasPendingChanges: () =>
      runtime.pendingPages.getPending(options.activePageKey).some((page) => page.isDirty()),
    isExternalBusy: () => gate.isBusy() || closing.current && !issuingClose.current,
    onSameLocationApproved: closeAcceptedNavigation,
    commit,
    cancelPrompt: () => runtime.resolve('cancel'),
    notify: options.notify,
  });
  return { gate, urlNavigation: { ...urlNavigation, initialAddress: initialAddress.current,
    beginClose: () => {if(closing.current||urlNavigation.isPending())return false;closing.current=true;return true;},
    endClose: () => {closing.current=false;closeTarget.current=null;closeDiscards.current=new Set();},
    navigateForClose: async (target: AppNavigationState, discardScopes: ReadonlySet<string> = new Set()) => {
      closeTarget.current=options.scopeKey(target);closeDiscards.current=discardScopes;
      parking.current=options.scopeKey(store.getState().navigation.current);
      issuingClose.current=true;
      try{return await urlNavigation.request(target);}finally{issuingClose.current=false;parking.current=null;closeTarget.current=null;closeDiscards.current=new Set();}
    }, park: async (target: AppNavigationState) => {
    parking.current = options.scopeKey(store.getState().navigation.current);
    try { return await urlNavigation.request(target); } finally { parking.current = null; }
  }, resolveSaved: options.resolve } };
}
