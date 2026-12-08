import type { DesignerDocument } from '../models/designer/DesignerDocument';
import { canonicalJson } from './designerCanonicalJson';

import { legacyAttemptKey, workspaceStorageKey } from './designerWorkspaceStorage';
const attemptKey = (workspaceId: string) => workspaceStorageKey(legacyAttemptKey, workspaceId);

export function newSaveRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function readSaveAttempt(workspaceId = 'default'): DesignerDocument | null {
  const raw = localStorage.getItem(attemptKey(workspaceId));
  if (raw === null) return null;
  try {
    const attempt = JSON.parse(raw) as DesignerDocument;
    if(attempt.SchemaVersion !== 3 || typeof attempt.SaveRequestId !== 'string' || !attempt.SaveRequestId || !Array.isArray(attempt.AppPages) || !Array.isArray(attempt.AppLayoutMappings))throw new Error('Invalid receipt');
    return attempt;
  }catch{throw new Error('Stored Final Save receipt is invalid. Export and reconcile it before issuing a new SQL request.');}
}

export function writeSaveAttempt(payload: DesignerDocument, workspaceId = 'default'): void {
  localStorage.setItem(attemptKey(workspaceId), JSON.stringify(payload));
}

export function clearSaveAttempt(workspaceId = 'default'): boolean {
  try {
    localStorage.removeItem(attemptKey(workspaceId));
    return true;
  } catch {
    // Do not report the retry as resolved if the durable receipt remains.
    return false;
  }
}

/** Only the original unmodified snapshot can be retried with its request identity. */
export function prepareSaveAttempt(payload: DesignerDocument, prior: DesignerDocument | null): DesignerDocument {
  if (!prior) return { ...payload, SaveRequestId: newSaveRequestId() };
  const { SaveRequestId: _requestId, ...original } = prior;
  if (canonicalJson(original) !== canonicalJson(payload)) {
    throw new Error('An earlier Final Save has an uncertain outcome. Restore its draft and retry, or open the saved page after exporting your current work.');
  }
  return prior;
}
