import { designerApi } from './designerApi';
import { appTablesApi } from './appTablesApi';
import type { DesignerPage } from '../models/designer/DesignerDocument';
import { selectStandardModuleCandidates } from '../model/standardModuleCandidates';
import type { ModuleGenerationSelection } from '../models/generation/ProjectGeneration';

export const referenceModules = [
  { moduleId: 'countries', pageId: 1700, label: 'Country' },
  { moduleId: 'departments', pageId: 1100, label: 'Department' },
] as const;

/** Only committed revisions are eligible for generation. */
export async function loadReferenceModules(): Promise<ModuleGenerationSelection[]> {
  const pages = await designerApi.pages();
  const registered = referenceModules.filter((module) =>
    pages.some((page) => page.PageID === module.pageId && page.PageKey === module.moduleId),
  );
  return Promise.all(registered.map(async (module) => {
    const document = await designerApi.load(module.pageId);
    const expectedRevision = document.Revisions[String(module.pageId)];
    if (!expectedRevision) throw new Error(`Committed revision missing for ${module.label}.`);
    return { moduleId: module.moduleId, pageId: module.pageId, expectedRevision };
  }));
}

/** Discover new saved standard Pages without editing a per-module registry. */
export async function loadStandardModuleCandidates(): Promise<DesignerPage[]> {
  const [pages, tables] = await Promise.all([designerApi.designs(), appTablesApi.getAll()]);
  return selectStandardModuleCandidates(pages, tables, referenceModules.map((module) => module.moduleId));
}

export async function loadStandardModuleSelection(page: DesignerPage): Promise<ModuleGenerationSelection> {
  const document = await designerApi.load(page.PageID);
  const committed = document.AppPages.find((item) => item.PageID === page.PageID);
  const expectedRevision = document.Revisions[String(page.PageID)];
  if (!committed || !expectedRevision) throw new Error('Reload the committed page before preparing generation.');
  return { moduleId: committed.PageKey, pageId: committed.PageID, expectedRevision };
}
