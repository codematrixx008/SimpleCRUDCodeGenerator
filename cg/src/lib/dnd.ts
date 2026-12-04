import type { DragEvent } from 'react';
import { DND_MIME } from '../model';
import type { DragPayload } from '../types/ui';

/** Serialise a drag payload onto the native dataTransfer object. */
export function startDrag(e: DragEvent, payload: DragPayload): void {
  e.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
  if (payload.source === 'canvas') {
    e.dataTransfer.setData(`${DND_MIME}-${payload.kind}`, payload.id);
  }
  e.dataTransfer.effectAllowed = payload.source === 'canvas' ? 'move' : 'copyMove';
}

/** Read and parse our drag payload; null when the drag is unrelated/broken. */
export function readDrag(e: DragEvent): DragPayload | null {
  try {
    const raw = e.dataTransfer.getData(DND_MIME);
    return raw ? (JSON.parse(raw) as DragPayload) : null;
  } catch {
    return null;
  }
}

/** Cheap check used by `dragover` handlers, where payload data is unavailable. */
export function hasDrag(e: DragEvent): boolean {
  const types = e.dataTransfer && e.dataTransfer.types;
  return !!types && Array.from(types).includes(DND_MIME);
}

export function canvasDragKind(e: DragEvent): 'section' | 'control' | null {
  const types = Array.from(e.dataTransfer.types);
  if (types.includes(`${DND_MIME}-section`)) return 'section';
  if (types.includes(`${DND_MIME}-control`)) return 'control';
  return null;
}
