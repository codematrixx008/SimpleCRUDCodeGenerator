import type { Doc, PageNode, SectionNode, TableColumn } from '../types/model';
import { resolveDesignReference, resolveSectionComponent } from './sectionComponentIdentity';

/** Placement-specific settings; the GridID remains authoritative in AppSections. */
export type SectionEditorMode = 'popup' | 'inline' | 'inline-outside';

export interface SectionGridBinding {
  EditorMode?: SectionEditorMode;
  OwnerTypeBinding?: { RelatedColumnID: number; EntityTypeCode: string };
  ParentColumnID: number;
  ParentDisplayColumnID?: number;
  RelatedColumnID: number;
  AddEditDesignPageID?: number;
  ComponentDesignPageID?: number;
  AllowAdd: boolean;
  AllowEdit: boolean;
  AllowDelete: boolean;
  RequireSavedParent: true;
  RefreshAfterSave: true;
  RefreshAfterDelete: true;
}
export type SectionGridDraft = Omit<SectionGridBinding, 'ParentColumnID' | 'RelatedColumnID'> & {
  ParentColumnID?: number;
  RelatedColumnID?: number;
  /** Temporary client identity, resolved before the wire payload is sent. */
  designClientKey?: string;
  componentDesignClientKey?: string;
};
export function defaultSectionGridBinding(): SectionGridDraft {
  return { EditorMode: 'popup', AllowAdd: true, AllowEdit: true, AllowDelete: true, RequireSavedParent: true,
    RefreshAfterSave: true, RefreshAfterDelete: true };
}
/** The existing owner header accepts a scalar text display value, not a lookup or collection. */
export function isParentDisplayColumn(column: TableColumn): boolean {
  const m = column.metadata;
  return !!m && (m.dataType ?? column.type) === 'text' &&
    ['char', 'nchar', 'varchar', 'nvarchar'].includes(m.sqlDataType?.toLowerCase() ?? '') &&
    m.sqlIsRowVersion !== true && !['MCB', 'MSL'].includes(m.controlType ?? '');
}
export function resolveSectionGridBinding(doc: Doc, page: PageNode, section: SectionNode,
  resolvePage: (key: string) => number | null): SectionGridBinding | undefined {
  const binding = section.relatedGrid;
  if (!binding) return undefined; // Existing unrelated grids keep their contract.
  if (section.sectionType !== 'List' || !section.gridSettings) throw new Error('Related binding requires a Section Grid.');
  const parent = doc.schemas.tables.tables.find(t => t.id === page.primaryTableId);
  const related = doc.schemas.tables.tables.find(t => t.id === section.gridSettings?.tableId);
  if (!parent || !related || !binding.ParentColumnID || binding.ParentColumnID !== parent.metadata?.primaryKeyColumnId ||
      binding.RelatedColumnID === related.metadata?.primaryKeyColumnId || !related.columns.some(c => c.id === binding.RelatedColumnID)) {
    throw new Error(`${section.name}: select a valid parent primary key and related field.`);
  }
  if ((binding.ComponentDesignPageID || binding.componentDesignClientKey) && (section.gridSettings.executionMode === 'Standard' || section.gridSettings.gridId == null)) {
    const gridColumns = section.gridSettings.columns;
    if (!gridColumns.some(c => c.ColumnID === binding.RelatedColumnID) ||
        (binding.OwnerTypeBinding && !gridColumns.some(c => c.ColumnID === binding.OwnerTypeBinding!.RelatedColumnID)))
      throw new Error(`${section.name}: register the related filter columns in the GridID result set.`);
  }
  const displayId = binding.ParentDisplayColumnID;
  if (displayId != null && (!Number.isInteger(displayId) || displayId <= 0 ||
      !parent.columns.some(c => c.id === displayId && isParentDisplayColumn(c)) ||
      !(binding.ComponentDesignPageID || binding.componentDesignClientKey)))
    throw new Error(`${section.name}: select a registered parent text display field on a linked SectionList.`);
  const mode = binding.EditorMode ?? 'popup';
  if (!['popup', 'inline', 'inline-outside'].includes(mode)) throw new Error('Invalid editor mode.');
  const parentType = parent.columns.find(c => c.id === binding.ParentColumnID)?.metadata?.sqlDataType?.toLowerCase();
  const relatedType = related.columns.find(c => c.id === binding.RelatedColumnID)?.metadata?.sqlDataType?.toLowerCase();
  if (!parentType || !relatedType) throw new Error(`${section.name}: register SQL Data Type for ${!parentType ? parent.name + ' parent primary key' : related.name + ' related owner field'} in global column metadata.`);
  if (parentType !== 'int' || (relatedType !== 'int' && !(relatedType === 'nvarchar' && binding.OwnerTypeBinding && section.gridSettings.executionMode === 'Specialized')))
    throw new Error('Unsupported owner storage type combination.');
  if (binding.OwnerTypeBinding) {
    const { RelatedColumnID, EntityTypeCode } = binding.OwnerTypeBinding;
    const field = related.columns.find(c => c.id === RelatedColumnID);
    if (!field || RelatedColumnID === binding.RelatedColumnID || RelatedColumnID === related.metadata?.primaryKeyColumnId) throw new Error(`${section.name}: select a distinct owner type field.`);
    if (field.metadata?.sqlDataType?.toLowerCase() !== 'int') throw new Error(`${section.name}: ${field.name} requires SQL Data Type int in global column metadata.`);
    if (typeof EntityTypeCode !== 'string' || !EntityTypeCode.trim() || EntityTypeCode !== EntityTypeCode.trim() || EntityTypeCode.length > 30) throw new Error('Select a valid entity type code.');
  }
  const componentId = resolveDesignReference(doc, resolvePage, binding.componentDesignClientKey, binding.ComponentDesignPageID, 'SectionList');
  if (componentId === resolvePage(page.id) && componentId !== undefined) throw new Error('A SectionList cannot reference its host design.');
  const componentPage = componentId === undefined ? undefined : doc.pages.find(p => resolvePage(p.id) === componentId);
  let target = binding.designClientKey ? resolvePage(binding.designClientKey) : binding.AddEditDesignPageID;
  if (componentPage) {
    const definition = resolveSectionComponent(doc, componentPage, resolvePage);
    if (!definition || componentPage.primaryTableId !== related.id ||
        componentPage.sections?.[0].gridSettings?.gridId !== section.gridSettings.gridId) {
      throw new Error(`${section.name}: incompatible SectionList definition, GridID or Add/Edit reference.`);
    }
    if (displayId != null && !definition.Dependencies?.length)
      throw new Error('Parent display field requires a declared SectionList owner contract.');
    if (definition.ContextBindings?.some(c => c.ValueSource === 'ResolvedOwnerTypeId') && !binding.OwnerTypeBinding)
      throw new Error('Named owner type context requires an owner type binding.');
    const declared = definition.Dependencies?.find(d=>d.Role==='EmptyValues');
    if (declared && (declared.OwnerColumnID!==binding.RelatedColumnID || declared.OwnerTypeColumnID!==binding.OwnerTypeBinding?.RelatedColumnID)) throw Error('Declared owner column mismatch.');
    target = definition.AddEditDesignPageID;
    const canonicalGrid = componentPage.sections?.[0].gridSettings;
    if (!canonicalGrid) throw new Error(`${section.name}: linked SectionList grid is missing.`);
    if ((canonicalGrid.executionMode === 'Standard' || canonicalGrid.gridId == null) &&
        (!canonicalGrid.columns.some(c => c.ColumnID === binding.RelatedColumnID) ||
        (binding.OwnerTypeBinding && !canonicalGrid.columns.some(c => c.ColumnID === binding.OwnerTypeBinding!.RelatedColumnID))))
      throw new Error(`${section.name}: register the related filter columns in the independent GridID result set.`);
    // The document serializer allocates a new grid once for the independent definition.
  }
  if ((binding.AllowAdd || binding.AllowEdit) && !target) throw new Error(`${section.name}: select an Add/Edit design.`);
  if (binding.designClientKey && !componentPage) {
    const child = doc.pages.find(p => p.id === binding.designClientKey);
    if (!child || child.rootKind !== 'Popup' || child.purpose !== 'AddEdit' || child.primaryTableId !== related.id) {
      throw new Error(`${section.name}: incompatible Add/Edit design.`);
    }
  }
  if (target && doc.pendingPageDeletes?.includes(target)) throw new Error('Cannot delete a referenced Add/Edit design.');
  return { ParentColumnID: binding.ParentColumnID, RelatedColumnID: binding.RelatedColumnID!, EditorMode: mode,
    ...(displayId != null ? { ParentDisplayColumnID: displayId } : {}),
    ...(binding.OwnerTypeBinding ? { OwnerTypeBinding: binding.OwnerTypeBinding } : {}),
    ...(target ? { AddEditDesignPageID: target } : {}),
    ...(componentId !== undefined ? { ComponentDesignPageID: componentId } : {}), AllowAdd: binding.AllowAdd, AllowEdit: binding.AllowEdit,
    AllowDelete: binding.AllowDelete, RequireSavedParent: true, RefreshAfterSave: true, RefreshAfterDelete: true };
}
