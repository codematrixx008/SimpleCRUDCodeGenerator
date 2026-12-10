import type { DesignerDocument, DesignerGridSettings, DesignerPage } from '../models/designer/DesignerDocument';
import type { Doc, TableSchemaItem } from '../types/model';
import { designChoices, type DesignChoice } from './relatedDesignPlan';
import type { SectionGridDraft } from './sectionGridBinding';
import type { SectionComponentDraft } from './sectionComponentIdentity';
import { defaultSectionGridBinding } from './sectionGridBinding';
import { validSectionComponentName } from './sectionComponentIdentity';
import { validateSectionDependencies } from './sectionDependencies';
import { validateContextBindings } from './sectionContextBinding';
import { settingsFromDocument } from './designerGridSettings';
import { keyColumn, normalized, sqlType, validateMapping, writableField } from './relatedSectionSetup';

export interface ComponentSnapshot {
  ref: DesignChoice;
  grid: DesignerGridSettings;
  definition: SectionComponentDraft;
}
export function componentSnapshot(doc: Doc, ref: DesignChoice, saved?: DesignerDocument): ComponentSnapshot {
  let grid: DesignerGridSettings | undefined;
  let definition: SectionComponentDraft | undefined;
  if (ref.clientKey) {
    const p = doc.pages.find(p=>p.id===ref.clientKey);
    if (p?.rootKind !== 'Component' || p.purpose !== 'Custom' || p.primaryTableId !== ref.tableId || p.tabs.length || p.tabControl ||
      p.sections?.length !== 1 || p.sections[0].sectionType !== 'List' || p.sections[0].controls.length || p.sections[0].relatedGrid)
      throw Error('Invalid reusable SectionList definition.');
    grid = p.sections[0].gridSettings; definition = p.sectionComponent;
  } else {
    const root = saved?.AppLayoutMappings.find(r=>r.PageID===ref.pageId && r.ParentLayoutID===null && r.LayoutType==='Component');
    const page = saved?.AppPages.find(p=>p.PageID===ref.pageId);
    const children = saved?.AppLayoutMappings.filter(r=>r.ParentLayoutID===root?.LayoutID) ?? [];
    const section = saved?.AppSections.find(s=>children.length===1 && children[0].LayoutType==='Section' && s.SectionID===children[0].SectionID && s.SectionType==='Grid');
    const props = saved?.AppLayoutProperties.find(p=>p.LayoutID===root?.LayoutID)?.Settings;
    if (!root || !page?.IsActive || page.PrimaryTableID!==ref.tableId || props?.DesignPurpose!=='Custom' || !section ||
      saved?.AppLayoutMappings.some(l=>l.ParentLayoutID===children[0].LayoutID)) throw Error('Invalid saved SectionList definition.');
    definition = props.ComponentName ? { ComponentName:props.ComponentName, OwningModulePageID:props.OwningModulePageID,
      AddEditDesignPageID:props.AddEditDesignPageID, ContextBindings:props.ContextBindings, Dependencies:props.Dependencies } : undefined;
    grid = saved && settingsFromDocument(saved, section.GridID);
  }
  if (!grid || grid.tableId!==ref.tableId || !definition || !validSectionComponentName(definition.ComponentName) ||
      !(definition.ownerClientKey || definition.OwningModulePageID)) throw Error('SectionList owner or GridID contract is incomplete.');
  const contexts = validateContextBindings(definition.ContextBindings);
  const dependencies = validateSectionDependencies(definition.Dependencies);
  const specialized = grid.executionMode === 'Specialized';
  if (specialized && (!grid.gridId || !grid.executionRouteKey || !dependencies?.length || !contexts?.some(c=>c.ValueSource==='ParentKey')))
    throw Error('Specialized SectionList requires its registered grid route, owner context and complete declared dependencies.');
  if (!specialized && (dependencies?.length || contexts?.length || grid.gridId && grid.executionMode!=='Standard'))
    throw Error('Unsupported SectionList execution contract.');
  if (specialized && !definition.AddEditDesignPageID && !definition.addEditClientKey) throw Error('Select an Add/Edit design on the specialized SectionList.');
  return {ref,grid:structuredClone(grid),definition:{...definition,Dependencies:dependencies,ContextBindings:contexts}};
}
/** A snapshot is not enough: dependencies must resolve against the current draft/catalog. */
export function validateComponentReferences(doc:Doc,catalog:readonly DesignerPage[],tableId:number,definition:SectionComponentDraft){
  const valid=(kind:'Page'|'Popup',key:string|undefined,id:number|undefined)=>designChoices(doc,catalog,tableId,kind).some(c=>key?c.clientKey===key:id!=null&&(c.pageId===id||!!c.clientKey&&doc.persistence?.identities[c.clientKey]?.entityId===id));
  if(!valid('Page',definition.ownerClientKey,definition.OwningModulePageID)||((definition.addEditClientKey||definition.AddEditDesignPageID)&&!valid('Popup',definition.addEditClientKey,definition.AddEditDesignPageID)))throw Error('The reusable component owner or Add/Edit design is missing or inactive.');
}
export function linkComponentPatch(parent: TableSchemaItem, child: TableSchemaItem, binding: SectionGridDraft, snapshot: ComponentSnapshot, confirmedDirect = false) {
  const {definition,grid,ref}=snapshot;
  const specialized = grid.executionMode==='Specialized';
  validateMapping(parent,child,binding,specialized);
  if ((binding.AllowAdd||binding.AllowEdit)&&!definition.AddEditDesignPageID&&!definition.addEditClientKey) throw Error('Select a read-only placement or a component with an Add/Edit form.');
  if (!specialized && child.metadata?.isStandardGridSource!==true) throw Error('Related table is not eligible for Standard execution.');
  const declared=definition.Dependencies?.find(d=>d.Role==='EmptyValues');
  if (declared && (declared.OwnerColumnID!==binding.RelatedColumnID || declared.OwnerTypeColumnID!==binding.OwnerTypeBinding?.RelatedColumnID))
    throw Error('Selected relationship does not match the reusable component owner contract.');
  if (definition.ContextBindings?.some(c=>c.ValueSource==='ResolvedOwnerTypeId') !== !!binding.OwnerTypeBinding && specialized)
    throw Error('Entity-type context is incompatible with this component.');
  if (specialized) {
    const owner=child.columns.find(c=>c.id===binding.RelatedColumnID);
    if(!binding.OwnerTypeBinding&&!confirmedDirect&&normalized(owner?.name??'')!==normalized(keyColumn(parent)?.name??''))throw Error('Direct specialized owner does not match this parent; use its confirmed registered mapping in Advanced.');
    const context=definition.ContextBindings?.find(c=>c.ValueSource==='ParentKey');
    if (!context || context.ValueType!==(sqlType(owner)==='nvarchar'?'String':'Int32')) throw Error('Owner storage differs from declared parent context.');
  } else {
    if ([binding.RelatedColumnID,binding.OwnerTypeBinding?.RelatedColumnID].some(id=>id!=null && (!grid.columns.some(c=>c.ColumnID===id) ||
      !child.columns.some(c=>c.id===id && writableField(child,c))))) throw Error('Standard grid/CRUD contract does not contain the required owner fields.');
  }
  return {gridSettings:{...structuredClone(grid),referenceOnly:true}, relatedGrid:{...defaultSectionGridBinding(),...binding,
    ComponentDesignPageID:ref.pageId,componentDesignClientKey:ref.clientKey,
    AddEditDesignPageID:definition.AddEditDesignPageID,designClientKey:definition.addEditClientKey,
    ParentDisplayColumnID:definition.Dependencies?.length ? binding.ParentDisplayColumnID : undefined}};
}

/** Update loaded placement projections when their canonical definition is edited.
 * Unloaded placements continue to resolve the same persisted GridID and PageID. */
export function synchronizeRelatedPlacements(doc: Doc, componentId: string): Doc {
  const page=doc.pages.find(p=>p.id===componentId);
  const grid=page?.sections?.[0]?.gridSettings;
  const definition=page?.sectionComponent;
  if(page?.rootKind!=='Component'||!grid||!definition)return doc;
  const persisted=doc.persistence?.identities[componentId]?.entityId;
  const sync=(section:import('../types/model').SectionNode)=>{
    const binding=section.relatedGrid;
    if(!binding||!(binding.componentDesignClientKey===componentId||persisted!=null&&binding.ComponentDesignPageID===persisted))return section;
    return {...section,gridSettings:{...structuredClone(grid),referenceOnly:true},relatedGrid:{...binding,
      AddEditDesignPageID:definition.AddEditDesignPageID,designClientKey:definition.addEditClientKey}};
  };
  return {...doc,pages:doc.pages.map(p=>p.id===componentId?p:{...p,sections:p.sections?.map(sync),tabs:p.tabs.map(t=>({...t,children:t.children.map(c=>({...c,sections:c.sections.map(sync)}))}))})};
}
