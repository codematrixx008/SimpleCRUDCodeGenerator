export type BsToastKind = 'info' | 'success' | 'warning' | 'error';
export interface BsToastOptions {
  title?: string;
  duration?: number;
  /** Legacy alias. duration takes precedence. */
  timeout?: number;
  operationId?: string;
}
export interface BsToastItem extends BsToastOptions {
  id: string;
  kind: BsToastKind;
  message: string;
  duration: number;
}
export const BS_TOAST_DURATION = 2000;
export const BS_TOAST_VISIBLE = 3;
export const BS_TOAST_WAITING = 20;
export function toastDuration(value: number | undefined, fallback = BS_TOAST_DURATION): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}
export function enqueueToast(items: readonly BsToastItem[], item: BsToastItem, visible: number, waiting = BS_TOAST_WAITING): BsToastItem[] {
  if (item.operationId && items.some(x => x.operationId === item.operationId && x.kind === item.kind)) return [...items];
  if (items.length < visible + waiting) return [...items, item];
  // Prefer retaining failures over queued informational feedback. Never displace a visible item.
  if (item.kind === 'error' || item.kind === 'warning') {
    const index = items.findIndex((x, i) => i >= visible && (x.kind === 'info' || x.kind === 'success'));
    if (index >= 0) return [...items.slice(0, index), ...items.slice(index + 1), item];
  }
  return [...items];
}
