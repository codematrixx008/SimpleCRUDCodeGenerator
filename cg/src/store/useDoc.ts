import { refreshDesignerMetadata } from '../model/refreshDesignerMetadata';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Doc, TableSchema } from '../types/model';
import { createDoc, restoreDoc } from '../model';

const scope = import.meta.env.VITE_DRAFT_SCOPE;
export const DOC_KEY = scope && scope !== 'default'
  ? `smartoffice-code-generator-doc-v1:${scope}`
  : 'smartoffice-code-generator-doc-v1';
const RECOVERY_KEY = `${DOC_KEY}:recovery`;
const MAX_HISTORY = 100;

/** Restore the last saved document, falling back to the built-in template. */
function load(tables: TableSchema, key = DOC_KEY): Doc | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Doc> | null;
      if (saved && Array.isArray(saved.pages)) {
        return restoreDoc(saved, tables);
      }
    }
  } catch {
    /* ignore broken localStorage contents */
  }
  return null;
}

export type DocUpdater = (doc: Doc) => Doc;

/**
 * Document store with undo/redo and localStorage persistence.
 *
 *  - commit(fn, key?)  : change + push undo snapshot (same key within 800ms = one undo step)
 *  - live(fn)          : change without history
 *  - checkpoint(snap?) : push an undo snapshot manually
 *  - saveNow()         : flush to localStorage immediately
 */
export function useDoc(autosave: boolean, tables: TableSchema) {
  const [initial] = useState(() => {
    const saved = load(tables) ?? createDoc(tables);
    return { saved, working: load(tables, RECOVERY_KEY) ?? saved };
  });
  const [doc, setDocState] = useState<Doc>(initial.working);
  const ref = useRef<Doc>(doc);
  const [saved, setSaved] = useState<Doc>(initial.saved);
  const dirty = JSON.stringify(doc) !== JSON.stringify(saved);
  const undoStack = useRef<Doc[]>([]);
  const redoStack = useRef<Doc[]>([]);
  const last = useRef<{ key: string | null; t: number }>({ key: null, t: 0 });
  const [, forceRender] = useState(0);

  const set = useCallback((next: Doc) => {
    ref.current = next;
    setDocState(next);
  }, []);

  const pushUndo = useCallback((snapshot: Doc) => {
    undoStack.current.push(snapshot);
    if (undoStack.current.length > MAX_HISTORY) undoStack.current.shift();
    redoStack.current = [];
  }, []);

  const checkpoint = useCallback(
    (snapshot?: Doc) => {
      pushUndo(snapshot || ref.current);
      last.current = { key: null, t: 0 };
      forceRender((n) => n + 1);
    },
    [pushUndo]
  );

  const commit = useCallback(
    (fn: DocUpdater, key?: string | null) => {
      const next = fn(ref.current);
      if (next === ref.current) return;
      const now = Date.now();
      const merge = !!key && last.current.key === key && now - last.current.t < 800;
      if (!merge) pushUndo(ref.current);
      last.current = { key: key || null, t: now };
      set(next);
    },
    [pushUndo, set]
  );

  const live = useCallback((fn: DocUpdater) => set(fn(ref.current)), [set]);

  const undo = useCallback(() => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push(ref.current);
    last.current = { key: null, t: 0 };
    set(previous);
  }, [set]);

  const redo = useCallback(() => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(ref.current);
    last.current = { key: null, t: 0 };
    set(next);
  }, [set]);

  const saveNow = useCallback((): boolean => {
    try {
      localStorage.setItem(DOC_KEY, JSON.stringify(ref.current));
      localStorage.removeItem(RECOVERY_KEY);
      setSaved(ref.current);
      return true;
    } catch {
      return false;
    }
  }, []);

  /** Recovery only: do not change the local dirty checkpoint before the API commits. */
  const persistRecovery = useCallback((): boolean => {
    try {
      localStorage.setItem(RECOVERY_KEY, JSON.stringify(ref.current));
      return true;
    } catch {
      return false;
    }
  }, []);

  /** A server readback is a new history boundary; old snapshots contain obsolete IDs. */
  const acceptCommitted = useCallback((next: Doc): boolean => {
    set(next);
    setSaved(next);
    undoStack.current = [];
    redoStack.current = [];
    last.current = { key: null, t: 0 };
    try {
      localStorage.setItem(DOC_KEY, JSON.stringify(next));
      localStorage.removeItem(RECOVERY_KEY);
      return true;
    } catch {
      return false;
    }
  }, [set]);

  const discard = useCallback((): boolean => {
    try {
      localStorage.setItem(DOC_KEY, JSON.stringify(saved));
      localStorage.removeItem(RECOVERY_KEY);
      set(saved);
      undoStack.current = [];
      redoStack.current = [];
      return true;
    } catch { return false; }
  }, [saved, set]);

  // Global metadata commits are not layout Undo operations. Rebase every snapshot.
  const refreshMetadata = useCallback((tables: TableSchema): boolean => {
    const next = refreshDesignerMetadata(ref.current,tables);
    const checkpoint = refreshDesignerMetadata(saved,tables);
    undoStack.current=undoStack.current.map(d=>refreshDesignerMetadata(d,tables));
    redoStack.current=redoStack.current.map(d=>refreshDesignerMetadata(d,tables));
    last.current={key:null,t:0};
    set(next);setSaved(checkpoint);
    try {
      localStorage.setItem(DOC_KEY,JSON.stringify(checkpoint));
      if(JSON.stringify(next)!==JSON.stringify(checkpoint))localStorage.setItem(RECOVERY_KEY,JSON.stringify(next));
      else localStorage.removeItem(RECOVERY_KEY);
      return true;
    }catch{return false;}
  },[saved,set]);

  /* Autosave is crash recovery only. Explicit Save Draft is the navigation checkpoint. */
  useEffect(() => {
    if (!dirty) {
      // The in-memory checkpoint can advance after SQL commits even when the
      // browser write fails. Never erase the only recovery copy in that case.
      try {
        if (localStorage.getItem(DOC_KEY) === JSON.stringify(doc)) {
          localStorage.removeItem(RECOVERY_KEY);
        }
      } catch { /* retain recovery when storage is unavailable */ }
      return undefined;
    }
    if (!autosave) return undefined;
    const flushRecovery = () => {
      try {
        localStorage.setItem(RECOVERY_KEY, JSON.stringify(ref.current));
      } catch {
        /* ignore quota / privacy mode errors */
      }
    };
    const timer = setTimeout(flushRecovery, 300);
    // Closing/reloading immediately after an edit must not lose the draft to
    // the debounce. Reading ref.current also captures the latest synchronous edit.
    window.addEventListener('pagehide', flushRecovery);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', flushRecovery);
    };
  }, [doc, autosave, dirty]);

  return {
    doc,
    dirty,
    discard,
    ref,
    commit,
    live,
    checkpoint,
    undo,
    redo,
    saveNow,
    persistRecovery,
    refreshMetadata,
    acceptCommitted,
    canUndo: undoStack.current.length > 0,
    canRedo: redoStack.current.length > 0,
  };
}
