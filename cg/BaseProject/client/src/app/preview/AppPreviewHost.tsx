import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react';
import { useSelector, useStore } from 'react-redux';
import { useLocation } from 'react-router';
import type { AppDataContext } from '../../framework/data/api/contracts';
import { PreviewHost, usePreviewPort } from '../../framework/preview';
import { createPreviewIntentController } from '../../framework/preview/previewIntentController';
import { createPreviewPrefetchCoordinator, DEFAULT_PREVIEW_PREFETCH_POLICY } from '../../framework/preview/prefetch/previewPrefetchCoordinator';
import type { AppStore } from '../../framework/state/store';
import { getAccountSessionRevision, getAccountUserId } from '../../framework/userContext/accountSession';
import { employeeEnvironment } from '../config/runtimeEnv';
import type { PreviewGridEvent, PreviewRuntimeOptions, PreviewSurface, PreviewWarmWork } from './previewBinding.types';
import { resolvePreviewEvent } from './previewBindings';
import { previewRegistry } from './previewRegistry';
import { recordPreviewUserScope } from './previewScope';

interface HoverEndEvent { rowId: string; previewKey: string; reason?: 'leave' | 'navigate' }
interface VisibleBatch { viewKey: string; requests: PreviewGridEvent[] }
type PreviewEventHandler = (source: string, event: PreviewGridEvent, surface: PreviewSurface, options: PreviewRuntimeOptions) => void;
interface AppPreviewPort {
  request: PreviewEventHandler;
  closeSource: (source: string) => void;
  warm: PreviewEventHandler;
  cancelWarm: () => void;
  visible: (source: string, batch: VisibleBatch, surface: PreviewSurface, options: PreviewRuntimeOptions) => void;
  hoverStart: PreviewEventHandler;
  hoverEnd: (source: string, event: HoverEndEvent) => void;
}
interface IntentCandidate {
  key: string;
  anchor: HTMLElement;
  source: string;
  event: PreviewGridEvent;
  surface: PreviewSurface;
  options: PreviewRuntimeOptions;
}
interface HostCallbacks {
  enter: MutableRefObject<() => void>;
  leave: MutableRefObject<() => void>;
  dismiss: MutableRefObject<() => void>;
}
const AppPreviewContext = createContext<AppPreviewPort | null>(null);
const intentKey = (source: string, rowId: string, key: string) => JSON.stringify([source, rowId, key]);

export function useAppPreviewPort(): AppPreviewPort {
  const port = useContext(AppPreviewContext);
  if (!port) throw Error('AppPreviewHost is missing');
  return port;
}

/** Reuses the existing popup engine, registration, positioning and content contract. */
export function AppPreviewHost({ children }: { children: ReactNode }) {
  const enter = useRef<() => void>(() => {});
  const leave = useRef<() => void>(() => {});
  const dismiss = useRef<() => void>(() => {});
  const onEnter = useCallback(() => enter.current(), []);
  const onLeave = useCallback(() => leave.current(), []);
  const onDismiss = useCallback(() => dismiss.current(), []);
  return <PreviewHost registry={previewRegistry} onPopupPointerEnter={onEnter}
    onPopupPointerLeave={onLeave} onDismiss={onDismiss}>
    <AppPreviewController callbacks={{ enter, leave, dismiss }}>{children}</AppPreviewController>
  </PreviewHost>;
}

function AppPreviewController({ children, callbacks }: { children: ReactNode; callbacks: HostCallbacks }) {
  const port = usePreviewPort();
  const location = useLocation();
  const reduxStore = useStore() as AppStore;
  const { scopeKey, baseUrl } = useSelector((state: { dataContext: AppDataContext }) => state.dataContext);
  const userScopeKey = recordPreviewUserScope(baseUrl, scopeKey, getAccountUserId(), getAccountSessionRevision());
  const scopeRef = useRef(userScopeKey);
  scopeRef.current = userScopeKey;
  const warmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewKeys = useRef(new Map<string, string>());
  const warmQueue = useRef<ReturnType<typeof createPreviewPrefetchCoordinator<PreviewWarmWork>> | null>(null);
  const intents = useRef<ReturnType<typeof createPreviewIntentController<IntentCandidate>> | null>(null);
  const openRef = useRef<(candidate: IntentCandidate) => void>(() => {});
  const closeRef = useRef<() => void>(() => {});
  if (!intents.current) intents.current = createPreviewIntentController<IntentCandidate>({
    open: candidate => openRef.current(candidate), close: () => closeRef.current(),
  });
  if (!warmQueue.current) warmQueue.current = createPreviewPrefetchCoordinator<PreviewWarmWork>({
    policy: { ...DEFAULT_PREVIEW_PREFETCH_POLICY, mode: employeeEnvironment.recordPreviewPrefetchMode },
    identity: work => work.identity,
    eligible: work => document.visibilityState !== 'hidden' &&
      !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData && work.eligible(scopeRef.current),
    fresh: work => work.fresh(), start: work => work.start(),
  });

  const cancelWarm = useCallback(() => {
    if (warmTimer.current !== null) clearTimeout(warmTimer.current);
    warmTimer.current = null;
  }, []);
  const cancelAllWarm = useCallback(() => {
    cancelWarm();
    if (visibleTimer.current !== null) clearTimeout(visibleTimer.current);
    visibleTimer.current = null;
  }, [cancelWarm]);
  callbacks.dismiss.current = () => {
    intents.current?.reset();
    cancelAllWarm();
    warmQueue.current?.cancel(false, true);
  };
  callbacks.enter.current = () => intents.current?.popupEnter();
  callbacks.leave.current = () => intents.current?.popupLeave();
  const close = useCallback(() => port.close(), [port]);
  closeRef.current = close;
  const resolve = useCallback((event: PreviewGridEvent, surface: PreviewSurface, options: PreviewRuntimeOptions) => {
    const result = resolvePreviewEvent(surface, event, options, scopeRef.current);
    return result && Object.hasOwn(previewRegistry, result.selection.key) ? result : null;
  }, []);
  const request = useCallback((source: string, event: PreviewGridEvent, surface: PreviewSurface,
    options: PreviewRuntimeOptions, mode: 'click' | 'hover' = 'click') => {
    const result = resolve(event, surface, options);
    if (!result) return;
    const didOpen = port.open({ ...result.selection, source, mode });
    if (didOpen && mode === 'click') intents.current?.pin();
  }, [resolve, port]);
  openRef.current = candidate => request(candidate.source, candidate.event, candidate.surface, candidate.options, 'hover');

  const closeSource = useCallback((source: string) => {
    port.closeSource(source);
    intents.current?.cancelPending(candidate => candidate.source === source);
    // A source/context switch must not retain a pinned selection or speculative work.
    intents.current?.reset();
    cancelAllWarm();
    warmQueue.current?.cancel();
    viewKeys.current.delete(source);
  }, [port, cancelAllWarm]);
  const hoverStart = useCallback((source: string, event: PreviewGridEvent, surface: PreviewSurface, options: PreviewRuntimeOptions) => {
    if (!employeeEnvironment.recordPreviewHoverEnabled || document.visibilityState === 'hidden' || !resolve(event, surface, options)) return;
    // Leave events use the caller row ID, even when its foreign key identifies the preview record.
    intents.current?.enter({ key: intentKey(source, event.rowId, event.previewKey), anchor: event.anchorEl, source, event, surface, options });
  }, [resolve]);
  const hoverEnd = useCallback((source: string, event: HoverEndEvent) => {
    intents.current?.leave(intentKey(source, event.rowId, event.previewKey), event.reason === 'navigate');
    if (event.reason === 'navigate') closeSource(source);
  }, [closeSource]);

  const workFor = useCallback((event: PreviewGridEvent, surface: PreviewSurface, options: PreviewRuntimeOptions): PreviewWarmWork | undefined => {
    const result = resolve(event, surface, options);
    if (!result) return;
    const registration = previewRegistry[result.selection.key];
    if (result.warm) return result.warm(reduxStore);
    if (!registration.warm) return;
    const scope = scopeRef.current;
    return {
      identity: JSON.stringify([scope, result.selection.key, result.selection.identity]),
      eligible: current => current === scope,
      fresh: () => false,
      start: () => {
        const controller = new AbortController();
        return {
          abort: () => controller.abort(),
          done: Promise.resolve().then(() => {
            if (!controller.signal.aborted) return registration.warm!(result.selection.context as never, controller.signal);
          }).then(() => ({})),
        };
      },
    };
  }, [resolve, reduxStore]);
  const warm = useCallback((source: string, event: PreviewGridEvent, surface: PreviewSurface, options: PreviewRuntimeOptions) => {
    cancelWarm();
    if (employeeEnvironment.recordPreviewPrefetchMode === 'off') return;
    const work = workFor(event, surface, options);
    if (!work) return;
    warmTimer.current = setTimeout(() => {
      warmTimer.current = null;
      if (!event.anchorEl.isConnected) return;
      warmQueue.current?.beginView(viewKeys.current.get(source) ?? source);
      warmQueue.current?.enqueue(work);
    }, 200);
  }, [cancelWarm, workFor]);
  const visible = useCallback((source: string, batch: VisibleBatch, surface: PreviewSurface, options: PreviewRuntimeOptions) => {
    if (employeeEnvironment.recordPreviewPrefetchMode !== 'visible-limited') return;
    if (visibleTimer.current !== null) clearTimeout(visibleTimer.current);
    cancelWarm();
    const viewKey = JSON.stringify([source, batch.viewKey]);
    viewKeys.current.set(source, viewKey);
    warmQueue.current?.beginView(viewKey);
    visibleTimer.current = setTimeout(() => {
      visibleTimer.current = null;
      warmQueue.current?.beginView(viewKey);
      for (const event of batch.requests.slice(0, 5)) {
        const work = workFor(event, surface, options);
        if (work) warmQueue.current?.enqueue(work);
      }
    }, 200);
  }, [cancelWarm, workFor]);

  const appPort = useMemo(() => ({ request, closeSource, hoverStart, hoverEnd, warm, cancelWarm, visible }),
    [request, closeSource, hoverStart, hoverEnd, warm, cancelWarm, visible]);
  useLayoutEffect(() => {
    close();
    intents.current?.reset();
    cancelAllWarm();
    warmQueue.current?.cancel(true);
    viewKeys.current.clear();
  }, [location.key, location.pathname, location.search, userScopeKey, close, cancelAllWarm]);
  useEffect(() => {
    const onScroll = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('.bs-anchored-popover')) return;
      close();
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') close(); };
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [close]);
  useEffect(() => () => { intents.current?.reset(); warmQueue.current?.cancel(); cancelAllWarm(); }, [cancelAllWarm]);
  return <AppPreviewContext.Provider value={appPort}>{children}</AppPreviewContext.Provider>;
}
