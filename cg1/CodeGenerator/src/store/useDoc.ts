import { refreshDesignerMetadata } from '../model/refreshDesignerMetadata';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Doc, TableSchema } from '../types/model';
import { createDoc, restoreDoc } from '../model';

import { legacyDocKey, workspaceStorageKey } from '../model/designerWorkspaceStorage';
import { sameDocument } from '../model/metadataChanges';
import { mergeLoadedDesignerDocument } from '../model/mergeLoadedDesignerDocument';
export const DOC_KEY = legacyDocKey;
const MAX_HISTORY = 100;

/** Preserve malformed recovery bytes until the user explicitly exports/repairs them. */
function load(tables: TableSchema, key = DOC_KEY): {doc:Doc|null;error:boolean} {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return {doc:null,error:false};
    const saved = JSON.parse(raw) as Partial<Doc> | null;
    if (!saved || !Array.isArray(saved.pages))throw new Error('Invalid saved document');
    return {doc:restoreDoc(saved, tables),error:false};
  } catch {return {doc:null,error:true};}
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
export function useDoc(autosave: boolean, tables: TableSchema, workspaceId = 'default') {
  const docKey = workspaceStorageKey(DOC_KEY, workspaceId);
  const recoveryKey = `${docKey}:recovery`;
  const [initial] = useState(() => {
    const checkpoint=load(tables,docKey),recovery=load(tables,recoveryKey);
    const saved=checkpoint.doc??createDoc(tables);
    return {saved,working:recovery.doc??saved,error:checkpoint.error||recovery.error};
  });
  const [storageError,setStorageError]=useState(initial.error);
  const blocked=useRef(initial.error);
  const [doc, setDocState] = useState<Doc>(initial.working);
  const ref = useRef<Doc>(doc);
  const [saved, setSaved] = useState<Doc>(initial.saved);
  const dirty = !sameDocument(doc, saved);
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
    if(blocked.current)return false;
    try {
      localStorage.setItem(docKey, JSON.stringify(ref.current));
      localStorage.removeItem(recoveryKey);
      setSaved(ref.current);
      return true;
    } catch {
      return false;
    }
  }, [docKey, recoveryKey]);

  /** Recovery only: do not change the local dirty checkpoint before the API commits. */
  const persistRecovery = useCallback((): boolean => {
    if(blocked.current)return false;
    try {
      localStorage.setItem(recoveryKey, JSON.stringify(ref.current));
      return true;
    } catch {
      return false;
    }
  }, [recoveryKey]);

  /** A server readback is a new history boundary; old snapshots contain obsolete IDs. */
  const acceptCommitted = useCallback((next: Doc): boolean => {
    set(next);
    setSaved(next);
    undoStack.current = [];
    redoStack.current = [];
    last.current = { key: null, t: 0 };
    try {
      localStorage.setItem(docKey, JSON.stringify(next));
      localStorage.removeItem(recoveryKey);
      return true;
    } catch {
      return false;
    }
  }, [set, docKey, recoveryKey]);

  const discard = useCallback((): boolean => {
    if(blocked.current)return false;
    try {
      localStorage.setItem(docKey, JSON.stringify(saved));
      localStorage.removeItem(recoveryKey);
      set(saved);
      undoStack.current = [];
      redoStack.current = [];
      return true;
    } catch { return false; }
  }, [saved, set, docKey, recoveryKey]);

  /** Apply an explicit discard to the working copy and its browser checkpoint. */
  const discardDesigns = useCallback((reset: DocUpdater) => {
    if (blocked.current) throw new Error('Repair browser recovery before discarding designs.');
    const next = reset(ref.current);
    const checkpoint = reset(saved);
    const previousRecovery = localStorage.getItem(recoveryKey);
    try {
      localStorage.setItem(recoveryKey, JSON.stringify(next));
      localStorage.setItem(docKey, JSON.stringify(checkpoint));
    } catch (failure) {
      try {
        if (previousRecovery === null) localStorage.removeItem(recoveryKey);
        else localStorage.setItem(recoveryKey, previousRecovery);
      } catch { /* keep the current in-memory draft if storage fails */ }
      throw failure;
    }
    // Discarded draft edits must not reappear through Undo or Redo.
    undoStack.current = [];
    redoStack.current = [];
    last.current = {key:null,t:0};
    setSaved(checkpoint);
    set(next);
  }, [saved, set, docKey, recoveryKey]);

  // Global metadata commits are not layout Undo operations. Rebase every snapshot.
  const refreshMetadata = useCallback((tables: TableSchema): boolean => {
    const next = refreshDesignerMetadata(ref.current,tables);
    const checkpoint = refreshDesignerMetadata(saved,tables);
    undoStack.current=undoStack.current.map(d=>refreshDesignerMetadata(d,tables));
    redoStack.current=redoStack.current.map(d=>refreshDesignerMetadata(d,tables));
    last.current={key:null,t:0};
    set(next);setSaved(checkpoint);
    if(blocked.current)return false;
    try {
      localStorage.setItem(docKey,JSON.stringify(checkpoint));
      if(!sameDocument(next,checkpoint))localStorage.setItem(recoveryKey,JSON.stringify(next));
      else localStorage.removeItem(recoveryKey);
      return true;
    }catch{return false;}
  },[saved,set,docKey,recoveryKey]);

  /** Opening a committed root is a history rebase, not a local edit. */
  const mergeLoaded = useCallback((incoming: Doc, expected: Doc): boolean => {
    if(blocked.current)throw new Error('Recovery storage is invalid. Export and repair it before loading another design.');
    if (ref.current !== expected) throw new Error('Working design changed during loading; retry.');
    const next = mergeLoadedDesignerDocument(expected, incoming);
    // A clean working set and its checkpoint must share the same rebase.
    const nextSaved = sameDocument(expected, saved) ? next : mergeLoadedDesignerDocument(saved, incoming);
    const undo = undoStack.current.map(snapshot => mergeLoadedDesignerDocument(snapshot, incoming));
    const redo = redoStack.current.map(snapshot => mergeLoadedDesignerDocument(snapshot, incoming));
    // Do not publish a partial in-memory rebase. Recovery is written first.
    const oldRecovery=localStorage.getItem(recoveryKey);
    try {
      localStorage.setItem(recoveryKey, JSON.stringify(next));
      localStorage.setItem(docKey, JSON.stringify(nextSaved));
    } catch(error) {
      try { if(oldRecovery===null)localStorage.removeItem(recoveryKey);else localStorage.setItem(recoveryKey,oldRecovery); } catch { /* keep durable recovery bytes if rollback is unavailable */ }
      throw error;
    }
    undoStack.current = undo; redoStack.current = redo;
    last.current = {key:null,t:0};
    set(next); setSaved(nextSaved);
    return true;
  }, [saved,set,docKey,recoveryKey]);

  const repairStorage=useCallback(()=>{
    try{localStorage.setItem(docKey,JSON.stringify(ref.current));localStorage.removeItem(recoveryKey);setSaved(ref.current);blocked.current=false;setStorageError(false);return true;}catch{return false;}
  },[docKey,recoveryKey]);

  /* Autosave is crash recovery only. Explicit Save Draft is the navigation checkpoint. */
  useEffect(() => {
    if (blocked.current)return undefined;
    if (!dirty) {
      // The in-memory checkpoint can advance after SQL commits even when the
      // browser write fails. Never erase the only recovery copy in that case.
      try {
        if (localStorage.getItem(docKey) === JSON.stringify(doc)) {
          localStorage.removeItem(recoveryKey);
        }
      } catch { /* retain recovery when storage is unavailable */ }
      return undefined;
    }
    const flushRecovery = () => {
      try {
        localStorage.setItem(recoveryKey, JSON.stringify(ref.current));
      } catch {
        /* ignore quota / privacy mode errors */
      }
    };
    const timer = autosave ? setTimeout(flushRecovery, 300) : undefined;
    // Closing/reloading immediately after an edit must not lose the draft to
    // the debounce. Reading ref.current also captures the latest synchronous edit.
    window.addEventListener('pagehide', flushRecovery);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', flushRecovery);
    };
  }, [doc, autosave, dirty, docKey, recoveryKey]);

  return {
    doc,
    dirty,
    storageError,
    repairStorage,
    discard,
    discardDesigns,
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
    mergeLoaded,
    canUndo: undoStack.current.length > 0,
    canRedo: redoStack.current.length > 0,
  };
}
