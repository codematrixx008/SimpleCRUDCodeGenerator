import type { Doc } from '../types/model';
import { deserializeDesignerDocument } from './designerDocumentDeserializer';

/** Recover the saved design and its required pending dependencies after a reload. */
export function restorePendingDesignerDeletion(doc: Doc, pageId: number): Doc {
  const pending = new Set(doc.pendingPageDeletes);
  if (!pending.has(pageId)) return doc;
  if (!doc.persistence) throw new Error('The saved design is missing from browser recovery.');
  const snapshot = doc.persistence.committed;
  const committed = deserializeDesignerDocument(snapshot, doc.schemas.tables);
  const savedById = new Map(committed.pages.map(page => [committed.persistence?.identities[page.id]?.entityId, page]));
  const pageByLayout = new Map(snapshot.AppLayoutMappings.map(row => [row.LayoutID, row.PageID]));
  const restoring = new Set([pageId]);
  for (const id of restoring) {
    for (const { LayoutID, Settings } of snapshot.AppLayoutProperties) {
      if (pageByLayout.get(LayoutID) !== id) continue;
      for (const dependency of [Settings.OwningModulePageID, Settings.AddEditDesignPageID,
        Settings.RelatedGrid?.ComponentDesignPageID, Settings.RelatedGrid?.AddEditDesignPageID]) {
        if (dependency != null && pending.has(dependency)) restoring.add(dependency);
      }
    }
  }
  const pages = [...doc.pages];
  for (const id of restoring) {
    const page = savedById.get(id);
    if (!page) throw new Error('The saved design is missing from browser recovery.');
    if (pages.some(current => current.id === page.id)) throw new Error('The saved design key conflicts with a draft.');
    const committedIndex = committed.pages.indexOf(page);
    const nextSavedIndex = pages.findIndex(current => committed.pages.findIndex(saved => saved.id === current.id) > committedIndex);
    pages.splice(nextSavedIndex < 0 ? pages.length : nextSavedIndex, 0, page);
    pending.delete(id);
  }
  return { ...doc, pages, pendingPageDeletes: [...pending] };
}
