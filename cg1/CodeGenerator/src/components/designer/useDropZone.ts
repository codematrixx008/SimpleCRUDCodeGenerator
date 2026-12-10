import { useState } from 'react';
import type { DragEvent } from 'react';
import { canvasDragKind, hasDrag, readDrag } from '../../lib/dnd';
import type { DragPayload } from '../../types/ui';

export interface DropZoneHandlers {
  onDragOver: (e: DragEvent<HTMLElement>) => void;
  onDragLeave: (e: DragEvent<HTMLElement>) => void;
  onDrop: (e: DragEvent<HTMLElement>) => void;
}

/**
 * Shared drag-and-drop zone behaviour: highlight while a designer payload is
 * over the element, then hand the parsed payload to the caller.
 */
export function useDropZone(
  onDrop: (payload: DragPayload, e: DragEvent<HTMLElement>) => void,
  acceptMove?: 'section' | 'control'
): {
  over: boolean;
  handlers: DropZoneHandlers;
} {
  const [over, setOver] = useState(false);

  const handlers: DropZoneHandlers = {
    onDragOver: (e) => {
      if (!hasDrag(e)) return;
      const kind = canvasDragKind(e);
      if (kind && kind !== acceptMove) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = kind ? 'move' : 'copy';
      if (!over) setOver(true);
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (e) => {
      if (!hasDrag(e)) return;
      const kind = canvasDragKind(e);
      if (kind && kind !== acceptMove) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(false);
      const payload = readDrag(e);
      if (payload) onDrop(payload, e);
    },
  };

  return { over, handlers };
}
