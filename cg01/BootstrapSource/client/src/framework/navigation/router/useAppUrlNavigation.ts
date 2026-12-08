import type { BsNotify } from 'my-bs-controls';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { historyRestorationAddress, waitForHistoryRestoration } from './historyRestoration';
import { useBlocker, useLocation, useNavigate, useHref } from 'react-router';
import { buildAppUrl } from './appRouteMapping';
import type { AppNavigationState } from '../appNavigation';
import type { AppRouteError, AppRouteResolution } from './resolveAppRoute';

interface Options {
  scopeToken: string;
  resolve: (
    pathname: string,
    search: string,
    signal: AbortSignal,
  ) => Promise<AppRouteResolution>;
  inspect?: (
    pathname: string,
    search: string,
  ) => { ok: true; navigation: AppNavigationState } | { ok: false; error: unknown };
  authorize: (target: AppNavigationState) => Promise<boolean>;
  hasPendingChanges: () => boolean;
  isExternalBusy: () => boolean;
  onSameLocationApproved: () => void;
  commit: (target: AppNavigationState) => void;
  cancelPrompt: () => void;
  notify: BsNotify;
}
type Success = Extract<AppRouteResolution, { ok: true }>;
/** One host boundary for PUSH/REPLACE/POP. Controls never touch browser history. */
export function useAppUrlNavigation(options: Options) {
  const location = useLocation(),
    navigate = useNavigate(),
    latest = useRef(options);
  latest.current = options;
  const routerBase = useHref('/').replace(/\/$/, '');
  const relativePath = (pathname: string) =>
    routerBase && pathname.startsWith(routerBase + '/')
      ? pathname.slice(routerBase.length)
      : pathname;
  const address = (location: { pathname: string; search: string }) =>
    relativePath(location.pathname) + location.search;
  const alive = useRef(true),
    generation = useRef(0),
    started = useRef('');
  const initialRequest = useRef<AbortController | null>(null),
    allowed = useRef<string | null>(null);
  const prepared = useRef<{ url: string; scope: string; result: Success } | null>(null);
  const attempt = useRef<{ key: string; controller: AbortController } | null>(null),
    sameRequest = useRef<AbortController | null>(null);
  const pending = useRef<((value: boolean) => void) | null>(null);
  const refreshTarget = useRef<(() => AppNavigationState) | null>(null);
  // Optional commit-time observer. Called only after WTN approval, before the List mounts.
  const pendingApproved = useRef<(() => void) | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [view, setView] = useState<{ key: string; error: AppRouteError | null }>({
    key: '',
    error: null,
  });
  const url = address(location),
    key = options.scopeToken + '|' + location.key + '|' + url;
  const restoringAddress = useRef<string | null>(null);
  const blocker = useBlocker(({ currentLocation, nextLocation, historyAction }) => {
    const next = address(nextLocation);
    if (allowed.current === next) {
      allowed.current = null;
      return false;
    }
    const current = address(currentLocation);
    restoringAddress.current = historyRestorationAddress(historyAction, current, next, address(window.location));
    return current !== next;
  });
  const blockerRef = useRef(blocker);
  blockerRef.current = blocker;
  const finish = (value: boolean) => {
    const done = pending.current;
    pending.current = null;
    refreshTarget.current = null;
    pendingApproved.current = null;
    done?.(value);
  };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      queueMicrotask(() => {
        if (!alive.current) {
          initialRequest.current?.abort();
          attempt.current?.controller.abort();
          sameRequest.current?.abort();
          latest.current.cancelPrompt();
          finish(false);
        }
      });
    };
  }, []);
  useLayoutEffect(() => {
    if (started.current === key) return;
    started.current = key;
    if (allowed.current === url) allowed.current = null;
    const ticket = ++generation.current;
    initialRequest.current?.abort();
    const controller = new AbortController();
    initialRequest.current = controller;
    const scope = latest.current.scopeToken;
    const apply = (result: AppRouteResolution) => {
      if (!alive.current || controller.signal.aborted || ticket !== generation.current) return;
      if (!result.ok) {
        setView({ key, error: result.error });
        finish(false);
        return;
      }
      if (result.canonicalUrl !== url) {
        prepared.current = { url: result.canonicalUrl, scope, result };
        allowed.current = result.canonicalUrl;
        void navigate(result.canonicalUrl, { replace: true });
        return;
      }
      pendingApproved.current?.();
      latest.current.commit(result.navigation);
      setView({ key, error: null });
      if (result.warning) latest.current.notify.warning(result.warning);
      finish(true);
    };
    const cached = prepared.current;
    if (cached?.url === url && cached.scope === scope) {
      prepared.current = null;
      apply(cached.result);
    } else {
      setView({ key: '', error: null });
      void latest.current
        .resolve(location.pathname, location.search, controller.signal)
        .then(apply)
        .catch((error) => {
          if (!controller.signal.aborted && alive.current && ticket === generation.current) {
            setView({ key, error: { status: 503, code: 'load-failed', message: String(error) } });
            finish(false);
          }
        });
    }
  }, [key, retryCount]);
  const blockedKey =
    blocker.state === 'blocked' ? blocker.location.key + '|' + address(blocker.location) : '';
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (sameRequest.current) {
      sameRequest.current.abort();
      latest.current.cancelPrompt();
      blocker.reset();
      finish(false);
      return;
    }
    if (attempt.current) {
      if (attempt.current.key !== blockedKey) {
        attempt.current.controller.abort();
        latest.current.cancelPrompt();
        blocker.reset();
        finish(false);
      }
      return;
    }
    if (latest.current.isExternalBusy()) {
      blocker.reset();
      finish(false);
      return;
    }
    const current = { key: blockedKey, controller: new AbortController() };
    attempt.current = current;
    const scope = latest.current.scopeToken;
    const restoring = restoringAddress.current;
    void (async () => {
      try {
        if (restoring) await waitForHistoryRestoration(restoring, current.controller.signal, {
          address: () => address(window.location),
          subscribe: listener => {
            window.addEventListener('popstate', listener);
            return () => window.removeEventListener('popstate', listener);
          },
        });
        if (current.controller.signal.aborted || !alive.current) return;
        const inspected = latest.current.inspect?.(
          relativePath(blocker.location.pathname),
          blocker.location.search,
        );
        if (inspected?.ok && latest.current.hasPendingChanges()) {
          const approved = await latest.current.authorize(inspected.navigation);
          if (!approved || current.controller.signal.aborted) {
            if (blockerRef.current.state === 'blocked') blockerRef.current.reset();
            finish(false);
            return;
          }
        }
        // Save may have assigned a real identity. Refresh programmatic targets only;
        // native Back/Forward retains its exact historical URL.
        const refreshedUrl = refreshTarget.current ? new URL(buildAppUrl(refreshTarget.current()), window.location.origin) : null;
        const result = await latest.current.resolve(
          refreshedUrl?.pathname ?? relativePath(blocker.location.pathname),
          refreshedUrl?.search ?? blocker.location.search,
          current.controller.signal,
        );
        if (current.controller.signal.aborted || !alive.current) return;
        if (!result.ok) {
          latest.current.notify.error(result.error.message);
          if (blockerRef.current.state === 'blocked') blockerRef.current.reset();
          finish(false);
          return;
        }
        const approved = await latest.current.authorize(result.navigation);
        if (current.controller.signal.aborted || !alive.current) return;
        const active = blockerRef.current;
        if (
          scope !== latest.current.scopeToken ||
          !approved ||
          active.state !== 'blocked' ||
          active.location.key + '|' + address(active.location) !== current.key
        ) {
          if (active.state === 'blocked') active.reset();
          finish(false);
          return;
        }
        prepared.current = { url: address(active.location), scope, result };
        active.proceed();
      } catch (error) {
        if (!current.controller.signal.aborted && alive.current) {
          latest.current.notify.error(String(error));
          if (blockerRef.current.state === 'blocked') blockerRef.current.reset();
          finish(false);
        }
      } finally {
        if (attempt.current === current) attempt.current = null;
      }
    })();
  // A repeated Back can target the same key; each blocker object is a new transaction.
  }, [blocker, blockedKey]);
  const request = async (target: AppNavigationState, requestOptions: {
    replace?: boolean; refreshTarget?: () => AppNavigationState;
    /** Optional generic approved-commit hook, not called on Cancel/route error. */
    onApproved?: () => void;
  } = {}): Promise<boolean> => {
    if (
      pending.current ||
      attempt.current ||
      sameRequest.current ||
      latest.current.isExternalBusy()
    )
      return false;
    let next: string;
    try {
      next = buildAppUrl(target);
    } catch (error) {
      latest.current.notify.error(error instanceof Error ? error.message : String(error));
      return false;
    }
    if (
      next === url &&
      view.key === key &&
      view.error === null &&
      !latest.current.hasPendingChanges()
    ) {
      requestOptions.onApproved?.();
      latest.current.onSameLocationApproved();
      // Registry labels can change without changing their immutable route IDs.
      // Refresh chrome without mutating the validated navigation projection/history.
      setView((current) => ({ ...current }));
      return true;
    }
    if (next === url) {
      const controller = new AbortController();
      sameRequest.current = controller;
      try {
        const targetUrl = new URL(next, window.location.origin),
          inspected = latest.current.inspect?.(targetUrl.pathname, targetUrl.search);
        if (
          inspected?.ok &&
          latest.current.hasPendingChanges() &&
          !(await latest.current.authorize(inspected.navigation))
        )
          return false;
        const result = await latest.current.resolve(
          targetUrl.pathname,
          targetUrl.search,
          controller.signal,
        );
        if (!result.ok) {
          latest.current.notify.error(result.error.message);
          return false;
        }
        if (controller.signal.aborted) return false;
        const approved = await latest.current.authorize(result.navigation);
        if (!approved || controller.signal.aborted) return false;
        requestOptions.onApproved?.();
        latest.current.commit(result.navigation);
        return true;
      } catch (error) {
        if (!controller.signal.aborted) latest.current.notify.error(String(error));
        return false;
      } finally {
        sameRequest.current = null;
      }
    }
    return new Promise<boolean>((done) => {
      pending.current = done;
      refreshTarget.current = requestOptions.refreshTarget ?? null;
      pendingApproved.current = requestOptions.onApproved ?? null;
      void navigate(next, { replace: requestOptions.replace ?? false });
    });
  };
  /** Only an already-approved command/validated modal Save may use this port. */
  const commitApproved = (target: AppNavigationState, replace = false) => {
    attempt.current?.controller.abort();
    sameRequest.current?.abort();
    latest.current.cancelPrompt();
    finish(false);
    if (blockerRef.current.state === 'blocked') blockerRef.current.reset();
    prepared.current = null;
    const next = buildAppUrl(target);
    allowed.current = next;
    void navigate(next, { replace: replace || next === url });
  };
  // Keep the existing shell/tab DOM mounted during a prevalidated SPA commit.
  // Layout projection updates its props before paint; bootstrap/error loads stay gated.
  const preparedTransition =
    !!prepared.current &&
    prepared.current.url === url &&
    prepared.current.scope === options.scopeToken &&
    view.key.startsWith(options.scopeToken + '|') &&
    view.error === null;
  return {
    ready: (view.key === key && view.error === null) || preparedTransition,
    error: view.key === key ? view.error : null,
    request,
    commitApproved,
    isPending: () =>
      !!pending.current ||
      !!attempt.current ||
      !!sameRequest.current ||
      blockerRef.current.state !== 'unblocked' ||
      !((view.key === key && view.error === null) || preparedTransition),
    retry: () => {
      started.current = '';
      setRetryCount((value) => value + 1);
    },
  };
}
