import type { DesignerGridSettings } from '../models/designer/DesignerDocument';
import type { TableSchemaItem } from '../types/model';
import type { SectionGridDraft } from './sectionGridBinding';
import { defaultSectionGridBinding } from './sectionGridBinding';
import { keyColumn, normalized, sqlType, validateMapping, writableField } from './relatedSectionSetup';
import { validateContextBindings, type SectionContextBinding } from './sectionContextBinding';
import { validateSectionDependencies, type SectionDependency } from './sectionDependencies';

/** Reviewed reference metadata, not a generator dispatch registry. Only existing GridIDs are eligible. */
export interface RegisteredRelatedContract {
  tableId: number; gridId: number; routeKey: string; moduleKey: string;
  componentName: string; formColumnIds: number[];
  columns: { id: number; wire: string; sqlType: string }[];
  contexts: SectionContextBinding[]; dependencies: SectionDependency[];
}
export interface RegisteredContractSelection { profile: RegisteredRelatedContract; grid: DesignerGridSettings }
export function registeredContractMapping(parent: TableSchemaItem, child: TableSchemaItem, contract: RegisteredContractSelection, entityCode: string): SectionGridDraft {
  const {profile,grid}=contract;
  if (profile.tableId!==child.id || child.metadata?.isStandardGridSource===true || grid.tableId!==child.id || grid.gridId!==profile.gridId || grid.executionMode!=='Specialized' || grid.executionRouteKey!==profile.routeKey || grid.rowIdColumnId!==keyColumn(child)?.id || !grid.referenceOnly)
    throw Error('Select the existing registered specialized GridID and matching execution route.');
  for(const expected of profile.columns) {
    const c=child.columns.find(c=>c.id===expected.id);
    if(!c || (c.metadata?.fieldName || c.name)!==expected.wire || sqlType(c)!==expected.sqlType)
      throw Error(`${child.name}.${expected.wire}: register SQL Data Type ${expected.sqlType} in global column metadata.`);
  }
  const deps=validateSectionDependencies(profile.dependencies);
  const contexts=validateContextBindings(profile.contexts);
  const factory=deps?.find(d=>d.Role==='EmptyValues');
  if(!factory || !contexts?.some(c=>c.ValueSource==='ParentKey') || contexts.some(c=>c.ValueSource==='ResolvedOwnerTypeId') !== (factory.OwnerTypeColumnID!==undefined)) throw Error('Incomplete declared specialized owner contract.');
  if(!profile.formColumnIds.length || profile.formColumnIds.some(id=>!child.columns.some(c=>c.id===id && writableField(child,c)) || id===factory.OwnerColumnID || id===factory.OwnerTypeColumnID)) throw Error('Declared Add/Edit fields are missing or not writable. Review table metadata.');
  if(!grid.columns.some(c=>c.ColumnID===factory.OwnerColumnID) || (factory.OwnerTypeColumnID!==undefined&&!grid.columns.some(c=>c.ColumnID===factory.OwnerTypeColumnID))) throw Error('The registered grid is missing its owner filter columns.');
  const binding={...defaultSectionGridBinding(),ParentColumnID:keyColumn(parent)?.id,RelatedColumnID:factory.OwnerColumnID,
    ...(factory.OwnerTypeColumnID!==undefined?{OwnerTypeBinding:{RelatedColumnID:factory.OwnerTypeColumnID,EntityTypeCode:entityCode}}:{})};
  validateMapping(parent,child,binding,true);
  const owner=child.columns.find(c=>c.id===factory.OwnerColumnID);
  if(contexts.find(c=>c.ValueSource==='ParentKey')?.ValueType!==(sqlType(owner)==='nvarchar'?'String':'Int32'))throw Error('Declared owner context storage type differs from the registered column.');
  if(factory.OwnerTypeColumnID===undefined && normalized(owner?.name??'')!==normalized(keyColumn(parent)?.name??''))throw Error('Direct owner field does not match the parent key.');
  return binding;
}
/** Only an unambiguous active catalog name match is suggested. User confirms before persistence. */
export function suggestRegisteredEntityType(parent:TableSchemaItem, rows:readonly {EntityTypeCode:string;EntityTypeName:string}[]) {
  const matches=rows.filter(r=>normalized(r.EntityTypeName)===normalized(parent.name));
  return matches.length===1?matches[0].EntityTypeCode:'';
}
