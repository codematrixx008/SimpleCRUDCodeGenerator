import type { Doc } from '../types/model';
import { deserializeDesignerDocument } from './designerDocumentDeserializer';
import { relatedDesignUsages } from './relatedDesignUsage';
import { synchronizeRelatedPlacements } from './relatedComponentLink';

/** Reset the selected designs to SQL readback, or remove them if they were never committed. */
export function discardDesignerDrafts(doc: Doc, keys: ReadonlySet<string>): Doc {
  const selected = doc.pages.filter(page => keys.has(page.id));
  if (!selected.length) return doc;
  const committed = doc.persistence
    ? deserializeDesignerDocument(doc.persistence.committed, doc.schemas.tables)
    : null;
  const saved = new Map(committed?.pages.map(page => [page.id, page]));
  const removed = selected.filter(page => !saved.has(page.id));
  if (removed.some(page => doc.persistence?.identities[page.id]?.entityId != null))
    throw new Error('A saved design is missing from the committed snapshot.');

  let next = {
    ...doc,
    pages: doc.pages.flatMap(page => {
      if (!keys.has(page.id)) return [page];
      const baseline = saved.get(page.id);
      return baseline ? [baseline] : [];
    }),
  };
  // Rebuild placements affected by a restored reusable component.
  for (const page of selected) {
    if (saved.has(page.id)) next = synchronizeRelatedPlacements(next, page.id);
  }
  for (const page of removed) {
    const usages = relatedDesignUsages(next, [], page);
    if (usages.length) throw new Error('Cannot discard ' + page.name + ' while it is used by ' + usages[0].label + '.');
  }
  return next;
}
