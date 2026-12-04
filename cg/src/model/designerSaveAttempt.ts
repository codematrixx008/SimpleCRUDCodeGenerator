import type { DesignerDocument } from '../models/designer/DesignerDocument';
import { canonicalJson } from './designerCanonicalJson';

const scope = import.meta.env.VITE_DRAFT_SCOPE ?? 'default';
const ATTEMPT_KEY = `smartoffice-designer-save-attempt:${scope}`;

export function newSaveRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function readSaveAttempt(): DesignerDocument | null {
  try {
    const raw = localStorage.getItem(ATTEMPT_KEY);
    if (!raw) return null;
    const attempt = JSON.parse(raw) as DesignerDocument;
    return attempt.SchemaVersion === 3 && typeof attempt.SaveRequestId === 'string' ? attempt : null;
  } catch {
    return null;
  }
}

export function writeSaveAttempt(payload: DesignerDocument): void {
  localStorage.setItem(ATTEMPT_KEY, JSON.stringify(payload));
}

export function clearSaveAttempt(): boolean {
  try {
    localStorage.removeItem(ATTEMPT_KEY);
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
