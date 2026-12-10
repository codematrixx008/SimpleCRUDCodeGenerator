import type { Doc } from '../types/model';
import { effectiveRootKind } from './designerRootRules';
import { hasPendingDesignerChanges } from './designerPendingState';
import type { GenerationRequest } from '../models/generation/GenerationResult';

export function generationSelection(doc: Doc, key: string | null, unavailable: boolean): GenerationRequest & { pageName: string } {
  if (unavailable) throw new Error('Wait for loading / saving or reconcile the unresolved Final Save.');
  const page = doc.pages.find(p => p.id === key);
  if (!page || effectiveRootKind(page) !== 'Page' || (page.purpose !== undefined && page.purpose !== 'Main'))
    throw new Error('Select a saved Main Page for Standard CRUD generation.');
  // Conservative whole-document gate also protects unsaved registered sibling / related changes.
  if (hasPendingDesignerChanges(doc)) throw new Error('Please Final Save the working designs before generating code.');
  const pageId = doc.persistence?.identities[page.id]?.entityId;
  const expectedRevision = pageId ? doc.persistence?.committed.Revisions[String(pageId)] : undefined;
  if (!pageId || pageId <= 0 || !expectedRevision) throw new Error('Please Final Save the selected design before generating code.');
  return { pageId, expectedRevision, pageName: page.name };
}

/** Whole project generation does not require an active document. */
export function validateProjectGeneration(doc: Doc, unavailable: boolean): void {
  if (unavailable) throw new Error('Wait for loading / saving or reconcile the unresolved Final Save.');
  if (hasPendingDesignerChanges(doc)) throw new Error('Please Final Save the working designs before generating code.');
}
