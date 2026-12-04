import type { Doc } from '../types/model';
import { deserializeDesignerDocument } from './designerDocumentDeserializer';
import { serializeDesignerDocument } from './designerDocumentSerializer';
import { canonicalJson } from './designerCanonicalJson';

/** Local draft save does not make a document committed. Compare the working tree
 * with the last relational readback, excluding unrelated metadata editor state. */
export function hasPendingDesignerChanges(doc: Doc): boolean {
  if (doc.pendingPageDeletes?.length) return true;
  if (!doc.persistence) return doc.pages.length > 0;
  try {
    const committed = deserializeDesignerDocument(doc.persistence.committed, doc.schemas.tables);
    return canonicalJson(serializeDesignerDocument(committed)) !== canonicalJson(serializeDesignerDocument(doc)) ||
      doc.pages.some((page) => page.legacyConversion);
  } catch {
    // If metadata is incompatible, never claim that the working document is committed.
    return true;
  }
}
