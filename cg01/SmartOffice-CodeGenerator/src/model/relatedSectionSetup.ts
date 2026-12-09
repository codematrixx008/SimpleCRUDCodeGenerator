import type { DesignerDocument } from '../models/designer/DesignerDocument';
import type { Doc, LocateEntry, TableColumn, TableSchemaItem } from '../types/model';
import type { SectionGridDraft } from './sectionGridBinding';
import { defaultSectionGridBinding } from './sectionGridBinding';
import { effectiveRootKind } from './designerRootRules';
import { newGridSettings } from './designerGridSettings';
import { auditRoleSettings } from './sqlColumnProperties';
import { isIncludedInForm } from './databaseMetadata';

/** Transient, metadata-only suggestions. A name match is never a persisted FK. */
export function canSetupRelated(entry: LocateEntry | null | undefined): boolean {
  return !!entry && effectiveRootKind(entry.page) === 'Page' && entry.child?.childTabType === 'Detail' &&
    !entry.page.locked && !entry.tab?.locked && !entry.child.locked && (!entry.section ||
      entry.section.sectionType === 'List' && !entry.section.locked && !entry.section.controls.length);
}
export const sqlType = (c: TableColumn | undefined) => c?.metadata?.sqlDataType?.toLowerCase();
export const keyColumn = (table: TableSchemaItem) => table.columns.find(c => c.id === table.metadata?.primaryKeyColumnId);
export const normalized = (name: string) => name.replace(/[^a-z0-9]/gi, '').toLowerCase();
export function isSystemColumn(table: TableSchemaItem, column: TableColumn) {
  const m = column.metadata;
  return column.id === table.metadata?.primaryKeyColumnId || !m || m.sqlIsIdentity === true ||
    m.sqlIsComputed === true || m.sqlIsRowVersion === true || !!auditRoleSettings(m).value ||
    normalized(column.name) === normalized(table.metadata?.softDeleteColumnName ?? '');
}
export function writableField(table: TableSchemaItem, c: TableColumn) {
  const m = c.metadata;
  return !!m && !isSystemColumn(table, c) && m.isHidden !== true && m.isReadOnly !== true &&
    m.isDisabled !== true && !!m.fieldName && !!m.controlType && m.controlType !== 'ROV' && isIncludedInForm(m);
}
export function requiredField(table: TableSchemaItem, c: TableColumn) {
  return writableField(table, c) && (c.metadata?.isRequired === true ||
    (c.metadata?.sqlIsNullable === false && c.metadata?.sqlDefaultExpression == null));
}
export function ownerCandidates(parent: TableSchemaItem, child: TableSchemaItem, entityBased = false) {
  const pk = keyColumn(parent);
  if (sqlType(pk) !== 'int') return [];
  return child.columns.filter(c => c.id !== child.metadata?.primaryKeyColumnId &&
    (sqlType(c) === 'int' || entityBased && sqlType(c) === 'nvarchar'));
}
export function suggestOwnerColumn(parent: TableSchemaItem, child: TableSchemaItem) {
  const key = keyColumn(parent);
  if (!key) return undefined;
  const matches = ownerCandidates(parent, child).filter(c => normalized(c.name) === normalized(key.name));
  return matches.length === 1 ? matches[0].id : undefined;
}
/** Only root layouts carry PageID; descendants inherit the root identity. */
export function layoutsForPage(doc: DesignerDocument, pageId: number) {
  const roots = new Set(doc.AppLayoutMappings.filter(l=>l.PageID===pageId&&l.ParentLayoutID===null).map(l=>l.LayoutID));
  const seen = new Set(roots);
  let changed = true;
  while (changed) {
    changed = false;
    for (const l of doc.AppLayoutMappings) if(l.ParentLayoutID!=null&&seen.has(l.ParentLayoutID)&&!seen.has(l.LayoutID)) {seen.add(l.LayoutID);changed=true;}
  }
  return doc.AppLayoutMappings.filter(l=>seen.has(l.LayoutID));
}
export function confirmedMappings(doc: Doc, parentId: number, tableId: number): SectionGridDraft[] {
  // Only committed settings are evidence; local guesses must be confirmed separately.
  const saved = doc.persistence?.committed;
  if (!saved) return [];
  const pageIds = new Set(saved.AppPages.filter(p => p.PrimaryTableID === parentId).map(p => p.PageID));
  const layouts = [...pageIds].flatMap(id=>layoutsForPage(saved,id)).filter(l=>l.LayoutType==='Section');
  const result: SectionGridDraft[] = [];
  for (const l of layouts) {
    const section = saved.AppSections.find(s => s.SectionID === l.SectionID);
    if (!saved.AppGrids.some(g => g.GridID === section?.GridID && g.TableID === tableId)) continue;
    const binding = saved.AppLayoutProperties.find(p => p.LayoutID === l.LayoutID)?.Settings.RelatedGrid;
    if (binding && !result.some(b=>b.ParentColumnID===binding.ParentColumnID && b.RelatedColumnID===binding.RelatedColumnID &&
      b.OwnerTypeBinding?.RelatedColumnID===binding.OwnerTypeBinding?.RelatedColumnID && b.OwnerTypeBinding?.EntityTypeCode===binding.OwnerTypeBinding?.EntityTypeCode)) result.push(binding);
  }
  return result;
}
export function ownerIds(mapping: SectionGridDraft): Set<number> {
  return new Set([mapping.RelatedColumnID, mapping.OwnerTypeBinding?.RelatedColumnID].filter((x): x is number => x != null));
}
export function defaultFieldIds(table: TableSchemaItem, binding: SectionGridDraft) {
  const owners = ownerIds(binding);
  return {
    grid: table.columns.filter(c => !isSystemColumn(table, c) && !owners.has(c.id) && c.metadata?.isHidden !== true).map(c => c.id),
    form: table.columns.filter(c => writableField(table, c) && !owners.has(c.id)).map(c => c.id),
  };
}
export function draftSource(table: TableSchemaItem, parent: TableSchemaItem) {
  return { gridSettings: newGridSettings(table), relatedGrid: {
    ...defaultSectionGridBinding(), ParentColumnID: keyColumn(parent)?.id,
  } };
}
export function validateMapping(parent: TableSchemaItem, child: TableSchemaItem, binding: SectionGridDraft, specialized: boolean) {
  if (parent.id === child.id || !keyColumn(parent) || binding.ParentColumnID !== keyColumn(parent)?.id || sqlType(keyColumn(parent)) !== 'int')
    throw Error('Select a different registered related table and an INT parent primary key.');
  if (!ownerCandidates(parent, child, specialized && !!binding.OwnerTypeBinding).some(c => c.id === binding.RelatedColumnID))
    throw Error('Confirm a compatible related owner field.');
  const type = binding.OwnerTypeBinding;
  if (type && (type.RelatedColumnID === binding.RelatedColumnID || type.RelatedColumnID === child.metadata?.primaryKeyColumnId || !child.columns.some(c => c.id === type.RelatedColumnID && sqlType(c) === 'int') ||
      !type.EntityTypeCode.trim() || type.EntityTypeCode !== type.EntityTypeCode.trim() || type.EntityTypeCode.length > 30))
    throw Error('Confirm a registered entity type and a distinct INT discriminator field.');
}
