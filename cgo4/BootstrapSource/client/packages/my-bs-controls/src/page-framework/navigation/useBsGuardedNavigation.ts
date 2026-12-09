import { useRef } from 'react';
import { BsNavigationCoordinator, type BsNavigationTarget } from '../../navigation';
import { useBsPageRuntime } from '../runtime/BsPageRuntime';

export interface BsWorkspaceNavigationTarget extends BsNavigationTarget { workspace?: string }
interface Options {
  activeKey: () => string;
  canNavigate: (target: BsWorkspaceNavigationTarget) => boolean;
  preload: (target: BsWorkspaceNavigationTarget) => Promise<unknown>;
  commit: (target: BsWorkspaceNavigationTarget) => void;
  onError: (error: unknown) => void;
}
/** One serial gate for tabs, records, workspaces, and guarded commands. */
export function useBsGuardedNavigation(options: Options) {
  const runtime = useBsPageRuntime();
  const latest = useRef(options); latest.current = options;
  const busy = useRef(false);
  const overlayOnly = useRef(false);
  const coordinator = useRef<BsNavigationCoordinator | null>(null);
  if (!coordinator.current) coordinator.current = new BsNavigationCoordinator({
    pendingPages: runtime.pendingPages,
    pendingPagesFor: key => { const pages=runtime.pendingPages.getPending(key); return overlayOnly.current?pages.slice(0,1):pages; },
    activePageKey: () => overlayOnly.current ? '__bs_overlay_close__' : latest.current.activeKey(),
    canNavigate: target => latest.current.canNavigate(target),
    prompt: runtime.ask,
    // The adapter commits React state only after target code is ready as well.
    commit: () => undefined,
    onError: error => latest.current.onError(error),
  });
  const execute = async (target: BsWorkspaceNavigationTarget, command?: () => void | Promise<void>, prepare?: () => Promise<unknown>, onlyOverlay = false, authorizeOnly = false): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    overlayOnly.current = onlyOverlay;
    try {
      if (!latest.current.canNavigate(target)) return false;
      // Resolve code first, then inspect the latest form state. Edits made while
      // a chunk downloads must participate in the same Save/Discard/Cancel gate.
      if (prepare) await prepare(); else if (!command) await latest.current.preload(target);
      if (!await coordinator.current!.authorize(target)) return false;
      if (!latest.current.canNavigate(target)) return false;
      if (command) await command(); else if(!authorizeOnly)latest.current.commit(target);
      return true;
    } catch (error) { latest.current.onError(error); return false; }
    finally { busy.current = false; overlayOnly.current = false; }
  };
  return { isBusy:()=>busy.current, request: (target: BsWorkspaceNavigationTarget, command?: () => void | Promise<void>, prepare?: () => Promise<unknown>, onlyOverlay = false) => execute(target,command,prepare,onlyOverlay),
    authorize: (target: BsWorkspaceNavigationTarget, prepare?: () => Promise<unknown>) => execute(target,undefined,prepare,false,true) };
}
