import type { Doc, PageNode } from '../types/model';
import { validateSectionDependencies, type SectionDependency } from './sectionDependencies';
import { effectiveRootKind } from './designerRootRules';
import { validateContextBindings, type SectionContextBinding } from './sectionContextBinding';

/** The root design PageID is the artifact identity; these are persisted layout settings. */
export interface SectionComponentSettings {
  ComponentName: string;
  OwningModulePageID: number;
  AddEditDesignPageID?: number;
  ContextBindings?: SectionContextBinding[];
  Dependencies?: SectionDependency[];
}
export interface SectionComponentDraft extends Omit<SectionComponentSettings, 'OwningModulePageID'> {
  OwningModulePageID?: number;
  ownerClientKey?: string;
  addEditClientKey?: string;
}
export type ResolvePage = (key: string) => number | null;

/** Assign once at creation. Title edits must not invoke this function again. */
export function defaultSectionComponentName(title: string): string {
  const name = title.match(/[A-Za-z0-9]+/g)?.map(part => part[0].toUpperCase() + part.slice(1)).join('') ?? '';
  const base = /^[A-Z]/.test(name) ? name : `Section${name}`;
  return base.endsWith('Section') ? base : `${base}Section`;
}
export function validSectionComponentName(name: string): boolean {
  return /^[A-Z][A-Za-z0-9]{0,127}$/.test(name) && !/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(name);
}
/** Resolve a reference via the existing allocator, without creating a new identity. */
export function resolveDesignReference(doc: Doc, resolvePage: ResolvePage, key: string | undefined,
  id: number | undefined, label: string, required = false): number | undefined {
  if (key && id !== undefined) throw new Error(`${label}: ambiguous design reference.`);
  const value = key ? resolvePage(key) : id;
  if (value == null || value === 0 || !Number.isSafeInteger(value) || (!key && value < 0)) {
    if (required || key || id !== undefined) throw new Error(`${label}: select a valid design.`);
    return undefined;
  }
  if (doc.pendingPageDeletes?.includes(value)) throw new Error(`Cannot delete a referenced ${label} design.`);
  return value;
}
export function resolveSectionComponent(doc: Doc, page: PageNode, resolvePage: ResolvePage): SectionComponentSettings | undefined {
  const component = page.sectionComponent;
  if (!component) return undefined; // Legacy Component designs are not migrated implicitly.
  if (effectiveRootKind(page) !== 'Component' || page.purpose !== 'Custom' || !page.primaryTableId || page.tabs.length || page.tabControl ||
      page.sections?.length !== 1 || page.sections[0].sectionType !== 'List' || page.sections[0].controls.length ||
      page.sections[0].gridSettings?.tableId !== page.primaryTableId || page.sections[0].relatedGrid) {
    throw new Error('A reusable SectionList definition requires a Component root with one direct grid of its primary table.');
  }
  if (!validSectionComponentName(component.ComponentName)) throw new Error('Invalid SectionList component name.');
  const owner = resolveDesignReference(doc, resolvePage, component.ownerClientKey, component.OwningModulePageID, 'owning module', true)!;
  const form = resolveDesignReference(doc, resolvePage, component.addEditClientKey, component.AddEditDesignPageID, 'Add/Edit');
  const self = resolvePage(page.id);
  if (owner === self || form === self || (form !== undefined && form === owner)) throw new Error('Invalid SectionList design dependency.');
  const ownerPage = doc.pages.find(p => resolvePage(p.id) === owner);
  if (ownerPage && (effectiveRootKind(ownerPage) !== 'Page' || ownerPage.primaryTableId !== page.primaryTableId)) throw new Error('Incompatible owning module design.');
  const formPage = doc.pages.find(p => resolvePage(p.id) === form);
  if (formPage && (effectiveRootKind(formPage) !== 'Popup' || formPage.purpose !== 'AddEdit' || formPage.primaryTableId !== page.primaryTableId)) throw new Error('Incompatible Add/Edit design.');
  const contexts = validateContextBindings(component.ContextBindings);
  if (contexts?.length && page.sections[0].gridSettings?.executionMode !== 'Specialized') throw new Error('Named contexts require a specialized execution contract.');
  const dependencies = validateSectionDependencies(component.Dependencies);
  if (dependencies && (!form || !contexts?.some(c=>c.ValueSource==='ParentKey'))) throw Error('Declared section requires Add/Edit and named contexts.');
  if (dependencies) {
    const factory=dependencies.find(d=>d.Role==='EmptyValues')!;
    const table=doc.schemas.tables.tables.find(t=>t.id===page.primaryTableId);
    if (!table?.columns.some(c=>c.id===factory.OwnerColumnID && c.id!==table.metadata?.primaryKeyColumnId) || (factory.OwnerTypeColumnID!==undefined && !table.columns.some(c=>c.id===factory.OwnerTypeColumnID && c.metadata?.sqlDataType==='int'))) throw Error('Invalid declared owner columns.');
    if (contexts!.some(c=>c.ValueSource==='ResolvedOwnerTypeId') !== (factory.OwnerTypeColumnID!==undefined)) throw Error('Declared context discriminator mismatch.');
  }
  return { ...(dependencies ? {Dependencies:dependencies}:{}), ComponentName: component.ComponentName, OwningModulePageID: owner, ...(form !== undefined ? { AddEditDesignPageID: form } : {}), ...(contexts?.length ? { ContextBindings: contexts } : {}) };
}
