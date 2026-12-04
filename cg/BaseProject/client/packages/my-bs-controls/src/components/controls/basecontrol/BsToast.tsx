import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BsToastMessage } from '../customcomponent/BsToast/BsToastMessage';
import { useBsMessages } from '../../../localization/BsMessagesProvider';
import { BS_TOAST_DURATION, BS_TOAST_VISIBLE, BS_TOAST_WAITING, enqueueToast, toastDuration, type BsToastItem, type BsToastKind, type BsToastOptions } from './BsToastQueue';
export type { BsToastItem, BsToastKind, BsToastOptions } from './BsToastQueue';
export type BsNotify = ((message: string, options?: BsToastOptions) => void) & Record<BsToastKind, (message: string, options?: BsToastOptions) => void>;
type Ctx = { show: (kind: BsToastKind, message: string, options?: BsToastOptions) => void; notify: BsNotify; dismiss: (id: string) => void };
const BsToastCtx = createContext<Ctx | null>(null);
export const useBsOptionalToast = () => useContext(BsToastCtx);
export const useBsToast = () => {
  const ctx = useBsOptionalToast();
  if (!ctx) throw new Error('useBsToast must be inside <BsToastProvider/>');
  return ctx;
};
export const useBsNotify = () => useBsToast().notify;
export function createBsNotify(show: Ctx['show']): BsNotify {
  return Object.assign((message: string, options?: BsToastOptions) => show('info', message, options), {
    info: (message: string, options?: BsToastOptions) => show('info', message, options),
    success: (message: string, options?: BsToastOptions) => show('success', message, options),
    warning: (message: string, options?: BsToastOptions) => show('warning', message, options),
    error: (message: string, options?: BsToastOptions) => show('error', message, options),
  });
}
function TimedToast({ item, dismiss, dismissLabel }: { item: BsToastItem; dismiss: (id: string) => void; dismissLabel: string }) {
  const remaining = useRef(item.duration);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  useEffect(() => {
    if (paused || item.duration === 0) return;
    const start = performance.now();
    const timer = window.setTimeout(() => dismiss(item.id), remaining.current);
    return () => { window.clearTimeout(timer); remaining.current = Math.max(0, remaining.current - (performance.now() - start)); };
  }, [paused, item.id, item.duration, dismiss]);
  return <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <BsToastMessage message={item.message} kind={item.kind} title={item.title} dismissLabel={dismissLabel} onDismiss={() => dismiss(item.id)} />
  </div>;
}
export function BsToastProvider({ children, defaultDuration = BS_TOAST_DURATION, maxVisible = BS_TOAST_VISIBLE }: {
  children: React.ReactNode; defaultDuration?: number; maxVisible?: number;
}) {
  const t = useBsMessages();
  const [state, setState] = useState<{ items: BsToastItem[]; overflow: number }>({ items: [], overflow: 0 });
  const sequence = useRef(0);
  const active = useRef(true);
  const seen = useRef(new Set<string>());
  const visible = Number.isFinite(maxVisible) ? Math.max(1, Math.min(3, Math.floor(maxVisible))) : BS_TOAST_VISIBLE;
  useEffect(() => { active.current = true; return () => { active.current = false; seen.current.clear(); }; }, []);
  const dismiss = useCallback((id: string) => setState(previous => ({ ...previous, items: previous.items.filter(item => item.id !== id) })), []);
  const show = useCallback<Ctx['show']>((kind, message, options) => {
    if (!active.current || !message.trim()) return;
    const key = options?.operationId ? JSON.stringify([options.operationId, kind]) : undefined;
    if (key && seen.current.has(key)) return;
    if (key) { seen.current.add(key); if (seen.current.size > 256) seen.current.delete(seen.current.values().next().value!); }
    const item = { ...options, id: String(++sequence.current), kind, message, duration: toastDuration(options?.duration ?? options?.timeout, toastDuration(defaultDuration)) };
    setState(previous => {
      const items = enqueueToast(previous.items, item, visible, BS_TOAST_WAITING);
      const dropped = items.length === previous.items.length;
      return { items, overflow: previous.overflow + (dropped ? 1 : 0) };
    });
  }, [defaultDuration, visible]);
  const notify = useMemo(() => createBsNotify(show), [show]);
  const ctx = useMemo(() => ({ show, notify, dismiss }), [show, notify, dismiss]);
  const overflowId = 'overflow-summary';
  useEffect(() => {
    if (!state.overflow || state.items.length >= visible) return;
    const id = `${overflowId}-${++sequence.current}`;
    setState(previous => {
      if (!previous.overflow || previous.items.length >= visible) return previous;
      return { overflow: 0, items: [...previous.items, { id, kind: 'warning', message: t('ToastOverflow', '{{count}} additional operation messages were not displayed.', { count: previous.overflow }), duration: toastDuration(defaultDuration) }] };
    });
  }, [state.overflow, state.items.length, visible, t, defaultDuration]);
  return <BsToastCtx.Provider value={ctx}>
    {children}
    {typeof document !== 'undefined' && createPortal(<div className="bs-toast-host" data-bs-toast-host="true">
      {state.items.slice(0, visible).map(item => <TimedToast key={item.id} item={item} dismiss={dismiss} dismissLabel={t('DismissMessage', 'Dismiss message')} />)}
    </div>, document.body)}
  </BsToastCtx.Provider>;
}
export const BsToast = { Provider: BsToastProvider, useToast: useBsToast };
