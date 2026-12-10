import { useRef, useState } from 'react';
import axios from 'axios';
import { designerApi } from '../api/designerApi';
import { deserializeDesignerDocument } from '../model/designerDocumentDeserializer';
import { serializeDesignerDocument } from '../model/designerDocumentSerializer';
import { clearSaveAttempt, prepareSaveAttempt, readSaveAttempt, writeSaveAttempt } from '../model/designerSaveAttempt';
import {legacyWorkspaceData} from '../model/designerWorkspaceStorage';
import type { Doc, TableSchema } from '../types/model';

function uncertain(error: unknown): boolean {
  return axios.isAxiosError(error) && (!error.response || error.response.status >= 500);
}

/** Prevent duplicate mutations and retry an interrupted response using the same request identity. */
export function useDesignerPersistence(tables: TableSchema, workspaceId = 'default') {
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [hasUncertainSave, setHasUncertainSave] = useState(() => {try{return legacyWorkspaceData(workspaceId).receipt || !!readSaveAttempt(workspaceId);}catch{return true;}});

  async function run<T>(action: () => Promise<T>): Promise<T> {
    if (inFlight.current) throw new Error('A Designer operation is already in progress.');
    inFlight.current = true;
    setBusy(true);
    try {
      return await action();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return {
    busy,
    hasUncertainSave,
    completeLocalCheckpoint: () => {
      const cleared = clearSaveAttempt(workspaceId);
      setHasUncertainSave(!cleared);
      return cleared;
    },
    save: (doc: Doc, reconcilePrevious = false, reviewedDeletionRevisions?: ReadonlyMap<number, string>) => run(async () => {
      if(legacyWorkspaceData(workspaceId).receipt)throw new Error('Unassociated legacy Final Save receipt. Export and reconcile it in its originating workspace before saving.');
      const previousAttempt = readSaveAttempt(workspaceId);
      const payload = reconcilePrevious && previousAttempt
        ? previousAttempt
        : prepareSaveAttempt(serializeDesignerDocument(doc, reviewedDeletionRevisions), previousAttempt);
      // If local storage is unavailable, do not initiate a write that cannot be safely reconciled.
      writeSaveAttempt(payload, workspaceId);
      let saved;
      let uncertainOutcome = !!previousAttempt;
      try {
        try {
          saved = await designerApi.save(payload);
        } catch (failure) {
          if (!uncertain(failure)) throw failure;
          // A transport failure does not mean rollback. The server reconciles this same ID first.
          uncertainOutcome = true;
          setHasUncertainSave(true);
          saved = await designerApi.save(payload);
        }
      } catch (failure) {
        if (!uncertainOutcome && !uncertain(failure) && axios.isAxiosError(failure) && failure.response) {
          setHasUncertainSave(!clearSaveAttempt(workspaceId));
        } else {
          setHasUncertainSave(true);
        }
        throw failure;
      }
      setHasUncertainSave(true);
      const next = deserializeDesignerDocument(saved, tables);
      // The caller must durably checkpoint the committed document before clearing
      // the receipt. Otherwise a reload can resurrect an obsolete local draft.
      return { ...next, schemas: doc.schemas, meta: doc.meta };
    }),
    load: (pageId: number, abandonPrevious = false) => run(async () => {
      if (legacyWorkspaceData(workspaceId).receipt)throw new Error('Unassociated legacy Final Save receipt. Reconcile it in its originating workspace.');
      if (readSaveAttempt(workspaceId) && !abandonPrevious) {
        throw new Error('Reconcile the earlier Final Save before opening another saved design.');
      }
      return deserializeDesignerDocument(await designerApi.load(pageId), tables);
    }),
  };
}
