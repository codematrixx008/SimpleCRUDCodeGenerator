import type { DesignerPage } from '../models/designer/DesignerDocument';
import type { Doc, PageNode, TableSchemaItem } from '../types/model';
import { effectiveRootKind } from './designerRootRules';
import { slug, toPageName } from './helpers';
import { defaultSectionComponentName } from './sectionComponentIdentity';

/** Local-only reference choice. Persist through the existing PageID allocator. */
export interface DesignChoice { value: string; label: string; tableId: number; pageId?: number; clientKey?: string }
export function designChoices(doc: Doc, catalog: readonly DesignerPage[], tableId: number, kind: 'Page' | 'Component' | 'Popup'): DesignChoice[] {
  const purpose = kind === 'Page' ? 'Main' : kind === 'Popup' ? 'AddEdit' : 'Custom';
  const deleted = new Set(doc.pendingPageDeletes ?? []);
  const loaded = new Set(doc.pages.flatMap(p => {
    const id = doc.persistence?.identities[p.id]?.entityId;
    return id ? [id] : [];
  }));
  return [
    ...doc.pages.filter(p => effectiveRootKind(p) === kind && (p.purpose === purpose || kind === 'Page' && p.purpose === undefined) &&
      p.primaryTableId === tableId && (kind !== 'Component' || !!p.sectionComponent) &&
      !deleted.has(doc.persistence?.identities[p.id]?.entityId ?? 0)).map(p => ({
        value: `draft:${p.id}`, label: p.name, tableId, clientKey: p.id,
      })),
    ...catalog.filter(p => p.IsActive && !deleted.has(p.PageID) && !loaded.has(p.PageID) && p.PrimaryTableID === tableId &&
      p.LayoutType === kind && (p.DesignPurpose === purpose || kind === 'Page' && !p.DesignPurpose) &&
      (kind !== 'Component' || !!p.ComponentName && !!p.OwningModulePageID)).map(p => ({
        value: `saved:${p.PageID}`, label: p.PageName, tableId, pageId: p.PageID,
      })),
  ].sort((a,b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));
}
export function designChoice(doc: Doc, catalog: readonly DesignerPage[], tableId: number, kind: 'Page'|'Popup'|'Component', value: string) {
  const selected = designChoices(doc, catalog, tableId, kind).find(x => x.value === value);
  if (!selected) throw Error('Selected design is no longer available or compatible. Refresh and reselect it.');
  return selected;
}
export function defaultChoice(choices: readonly DesignChoice[], allowCreate: boolean): string {
  return choices.length === 1 ? choices[0].value : choices.length === 0 && allowCreate ? 'new' : '';
}
export function uniqueDesignName(doc: Doc, catalog: readonly DesignerPage[], base: string, reserved: readonly string[] = []): string {
  const used = new Set([...doc.pages.map(p=>p.name), ...catalog.map(p=>p.PageName), ...reserved].flatMap(n=>[n.toLowerCase(),slug(n).toLowerCase()]));
  for (const p of catalog) used.add(p.PageKey.toLowerCase());
  const initial = toPageName(base);
  if (!initial) throw Error('A valid design name is required.');
  let name = initial;
  for (let n = 2; used.has(name.toLowerCase()) || used.has(slug(name).toLowerCase()); n++) name = `${initial}${n}`;
  return name;
}
export function bundleNames(doc: Doc, catalog: readonly DesignerPage[], table: TableSchemaItem) {
  const owner = uniqueDesignName(doc, catalog, table.name);
  const component = uniqueDesignName(doc, catalog, `${table.name}Section`, [owner]);
  const form = uniqueDesignName(doc, catalog, `${table.name}AddEdit`, [owner,component]);
  return { owner, component, form, componentName: defaultSectionComponentName(component) };
}
export function localPage(doc: Doc, choice: DesignChoice): PageNode | undefined {
  return choice.clientKey ? doc.pages.find(p=>p.id===choice.clientKey) : undefined;
}
