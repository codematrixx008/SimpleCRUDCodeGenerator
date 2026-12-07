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
    return raw ? parseDragPayload(JSON.parse(raw)) : null;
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

/** Validate all native drag input before it reaches document mutation. */
export function parseDragPayload(value: unknown): DragPayload | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const p=value as Record<string,unknown>;
  const str=(v:unknown):v is string=>typeof v==='string' && !!v.trim();
  const pos=(v:unknown)=>typeof v==='number' && Number.isSafeInteger(v) && v>0 && v<=2147483647;
  const offset=(v:unknown)=>typeof v==='number' && Number.isFinite(v);
  switch(p.source){
    case 'related':
      if(!pos(p.tableId)||!str(p.workspaceId))return null;
      if(p.kind==='table'||p.kind==='component'&&str(p.component)&&/^(?:saved:[1-9]\d*|draft:[\w-]+)$/.test(p.component)) return p as DragPayload;
      return null;
    case 'tool': return ['Page','Popup','Component','Drawer','tabControl','pageList','sectionList','sectionDetail','control'].includes(String(p.tool))?p as DragPayload:null;
    case 'canvas': return ['section','control'].includes(String(p.kind))&&str(p.id)&&offset(p.rowOffset)&&offset(p.colOffset)&&
      (p.ids===undefined||Array.isArray(p.ids)&&p.ids.every(str))?p as DragPayload:null;
    case 'schema': return (p.kind==='column'?str(p.table)&&str(p.field)&&(p.label===undefined||typeof p.label==='string'):
      p.kind==='child'?str(p.tabKey)&&str(p.key):['tab','section'].includes(String(p.kind))&&str(p.key))?p as DragPayload:null;
    default:return null;
  }
}
