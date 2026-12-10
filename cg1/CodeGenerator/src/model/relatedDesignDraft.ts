import type { Doc, PageNode, TableSchemaItem, SectionNode } from '../types/model';
import type { DesignerPage, DesignerGridSettings } from '../models/designer/DesignerDocument';
import { initializeTabControl, makeControl, makePage, makeSection } from './factory';
import { locate, nextControlPlacement, sectionRowSpanForControls, updateNode } from './tree';
import { defaultGridColumn, newGridSettings } from './designerGridSettings';
import { defaultSectionGridBinding, type SectionGridDraft } from './sectionGridBinding';
import { canSetupRelated, confirmedMappings, isSystemColumn, ownerIds, requiredField, validateMapping, writableField } from './relatedSectionSetup';
import { bundleNames, designChoice, designChoices } from './relatedDesignPlan';
import { componentSnapshot, linkComponentPatch, validateComponentReferences, type ComponentSnapshot } from './relatedComponentLink';
import { registeredContractMapping, type RegisteredContractSelection } from './registeredRelatedContract';
import { GRID_COLS, slug } from './helpers';
import { serializeDesignerDocument } from './designerDocumentSerializer';

export interface RelatedDraftRequest {
  sectionId: string; tableId: number; binding: SectionGridDraft;
  gridFields: number[]; formFields: number[];
  owner: string; form: string;
  /** Only a verified canonical snapshot may be reused. */
  component?: ComponentSnapshot;
  registeredContract?: RegisteredContractSelection;
  /** Saved form/owner control identities verified via the existing read API. */
  ownerFields?: readonly number[]; existingFormFields?: readonly number[];
}
function makeForm(name: string, table: TableSchemaItem, ids: readonly number[]): PageNode {
  const section = {...makeSection({name:'Details'},0,'Detail'),columns:GRID_COLS,colSpan:GRID_COLS,autoHeight:true};
  for (const c of table.columns.filter(c=>ids.includes(c.id))) {
    section.controls.push({...makeControl(c,table.name,section.controls.length), ...nextControlPlacement(section.controls,GRID_COLS)});
  }
  section.rowSpan=sectionRowSpanForControls(section.controls,GRID_COLS);
  return {...makePage(name),rootKind:'Popup',purpose:'AddEdit',primaryTableId:table.id,layoutUnits:GRID_COLS,
    showInMenu:false,sections:[section],tabs:[],tabControl:false};
}
function standardGrid(table: TableSchemaItem, ids: readonly number[], mapping: SectionGridDraft): DesignerGridSettings {
  const owners=ownerIds(mapping);
  const pk=table.metadata!.primaryKeyColumnId;
  const rows=table.columns.filter(c=>c.id===pk || owners.has(c.id) || ids.includes(c.id));
  return {...newGridSettings(table),executionMode:'Standard',rowIdColumnId:pk,
    columns:rows.map((c,i)=>defaultGridColumn(c,i,c.id===pk || owners.has(c.id) || !ids.includes(c.id)))};
}
export function localFormFields(page: PageNode | undefined): number[] {
  return page ? [...(page.sections??[]),...page.tabs.flatMap(t=>t.children.flatMap(c=>c.sections))].flatMap(s=>s.controls.flatMap(c=>c.columnId==null?[]:[c.columnId])) : [];
}
/** One pure transaction; caller commits only after all checks succeed. No SQL or file writes. */
export function createRelatedBundle(doc: Doc, catalog: readonly DesignerPage[], request: RelatedDraftRequest): Doc {
  const entry=locate(doc,request.sectionId);
  if (!canSetupRelated(entry) || !entry?.section || entry.kind!=='Section') throw Error('Select an unlocked Detail SectionList.');
  const existing=entry.section;
  if (existing.relatedGrid?.ComponentDesignPageID || existing.relatedGrid?.componentDesignClientKey) throw Error('This placement is already linked. Open its shared definition or create a new placement.');
  if (existing.gridSettings?.gridId != null && (existing.gridSettings.executionMode!=='Specialized' || existing.gridSettings.gridId !== (request.registeredContract?.grid.gridId ?? request.component?.grid.gridId))) throw Error('An existing registered placement cannot be replaced through rapid setup. Select its compatible canonical GridID.');
  const parent=doc.schemas.tables.tables.find(t=>t.id===entry.page.primaryTableId);
  const table=doc.schemas.tables.tables.find(t=>t.id===request.tableId);
  if (!parent || !table || entry.tab?.tableId!=null && entry.tab.tableId!==parent.id) throw Error('Parent and related tables must be registered.');
  const binding={...defaultSectionGridBinding(),...request.binding};
  let next: Doc;
  if (request.component) {
    const selection=designChoice(doc,catalog,table.id,'Component',request.component.ref.value);
    const snap=selection.clientKey?componentSnapshot(doc,selection):{...request.component,ref:selection};
    // Catalog identities must still be active and belong to the child table.
    validateComponentReferences(doc,catalog,table.id,snap.definition);
    const confirmed=confirmedMappings(doc,parent.id,table.id).some(b=>b.RelatedColumnID===binding.RelatedColumnID&&!b.OwnerTypeBinding);
    next=updateNode(doc,existing.id,linkComponentPatch(parent,table,binding,snap,confirmed));
  } else if (request.registeredContract) {
    const {profile,grid}=request.registeredContract;
    const proposed=registeredContractMapping(parent,table,request.registeredContract,binding.OwnerTypeBinding?.EntityTypeCode??'');
    if (binding.ParentColumnID!==proposed.ParentColumnID || binding.RelatedColumnID!==proposed.RelatedColumnID || binding.OwnerTypeBinding?.RelatedColumnID!==proposed.OwnerTypeBinding?.RelatedColumnID) throw Error('Confirm the declared relationship before registration.');
    if (designChoices(doc,catalog,table.id,'Component').length) throw Error('A reusable component already exists. Select it instead of creating a duplicate.');
    const additions:PageNode[]=[];
    const owners=designChoices(doc,catalog,table.id,'Page');
    const ownerRef=request.owner==='new'?undefined:designChoice(doc,catalog,table.id,'Page',request.owner);
    let ownerClientKey=ownerRef?.clientKey;
    if(ownerRef) {
      const local=doc.pages.find(p=>p.id===ownerClientKey);
      const savedId=ownerRef.pageId??(local?doc.persistence?.identities[local.id]?.entityId:undefined);
      const ownerKey=catalog.find(p=>p.PageID===savedId)?.PageKey??doc.persistence?.committed?.AppPages.find(p=>p.PageID===savedId)?.PageKey??(local?slug(local.name):'');
      if(ownerKey!==profile.moduleKey)throw Error('Owning module key must match the declared authored module: '+profile.moduleKey);
    } else {
      if(owners.length || [...doc.pages.map(p=>slug(p.name)),...catalog.map(p=>p.PageKey)].some(k=>k.toLowerCase()===profile.moduleKey.toLowerCase()))throw Error('Select the existing owning module; do not create a duplicate.');
      // Existing authored runtime module: register its metadata owner only, not a new Standard grid or CRUD.
      const name=profile.moduleKey[0].toUpperCase()+profile.moduleKey.slice(1);
      const owner=initializeTabControl({...makePage(name),rootKind:'Page',purpose:'Main',primaryTableId:table.id,layoutUnits:GRID_COLS,showInMenu:true,sections:[]},doc.schemas.tables,table.id);
      // Owner anchor represents the existing authored module, not a new standalone list route.
      owner.tabs[0].children=owner.tabs[0].children.filter(c=>c.childTabType==='Detail').map(c=>({...c,index:0}));
      additions.push(owner);ownerClientKey=owner.id;
    }
    if(request.form==='none')throw Error('The declared hook-backed contract requires its independent Add/Edit form.');
    const formRef=request.form==='new'?undefined:designChoice(doc,catalog,table.id,'Popup',request.form);
    let formKey=formRef?.clientKey;
    const fields=formRef?(formKey?localFormFields(doc.pages.find(p=>p.id===formKey)):request.existingFormFields??[]):profile.formColumnIds;
    if(fields.length!==profile.formColumnIds.length || profile.formColumnIds.some(id=>!fields.includes(id)))throw Error('Existing popup fields differ from the reviewed authored form. Select a compatible popup or create a new one.');
    const names=bundleNames(doc,catalog,table);
    if(!formRef){const popup=makeForm(names.form,table,fields);additions.push(popup);formKey=popup.id;}
    const component:PageNode={...makePage(names.component),rootKind:'Component',purpose:'Custom',primaryTableId:table.id,layoutUnits:GRID_COLS,showInMenu:false,tabs:[],tabControl:false,
      sections:[{...makeSection({name:existing.name},0,'List'),gridSettings:structuredClone(grid)}],
      sectionComponent:{ComponentName:profile.componentName,ownerClientKey,OwningModulePageID:ownerRef?.pageId,addEditClientKey:formKey,AddEditDesignPageID:formRef?.pageId,ContextBindings:profile.contexts,Dependencies:profile.dependencies}};
    additions.push(component);
    const withDefinitions={...doc,pages:[...doc.pages,...additions]};
    const ref=designChoices(withDefinitions,catalog,table.id,'Component').find(c=>c.clientKey===component.id)!;
    const snapshot=componentSnapshot(withDefinitions,ref);
    validateComponentReferences(withDefinitions,catalog,table.id,snapshot.definition);
    next=updateNode(withDefinitions,existing.id,linkComponentPatch(parent,table,binding,snapshot));
  } else {
    if (table.metadata?.isStandardGridSource!==true) throw Error('Specialized execution must reuse a compatible registered SectionList. Configure its missing contract in Advanced.');
    validateMapping(parent,table,binding,false);
    const owners=ownerIds(binding);
    const eligible=table.columns.filter(c=>writableField(table,c));
    if ([...owners].some(id=>!eligible.some(c=>c.id===id))) throw Error('Owner fields must be writable in the child CRUD contract.');
    if (request.gridFields.some(id=>!table.columns.some(c=>c.id===id && !owners.has(id) && !isSystemColumn(table,c) && c.metadata?.isHidden!==true)) ||
        request.formFields.some(id=>!eligible.some(c=>c.id===id && !owners.has(id)))) throw Error('Selected fields are no longer compatible.');
    if (!request.gridFields.length) throw Error('Select at least one visible grid field.');
    const names=bundleNames(doc,catalog,table);
    const additions: PageNode[]=[];
    const ownerRef=request.owner==='new'?undefined:designChoice(doc,catalog,table.id,'Page',request.owner);
    let ownerClientKey=ownerRef?.clientKey;
    const ownerPageId=ownerRef?.pageId;
    let ownerFields: readonly number[];
    if (!ownerRef) {
      if (doc.pages.some(p=>(p.rootKind===undefined||p.rootKind==='Page') && p.primaryTableId===table.id) || catalog.some(p=>p.IsActive&&p.LayoutType==='Page'&&p.PrimaryTableID===table.id))
        throw Error('An owning module already exists. Select it rather than duplicate it.');
      const owner=initializeTabControl({...makePage(names.owner),rootKind:'Page',purpose:'Main',primaryTableId:table.id,layoutUnits:GRID_COLS,showInMenu:true,sections:[]},doc.schemas.tables,table.id);
      additions.push(owner); ownerClientKey=owner.id; ownerFields=localFormFields(owner);
    } else ownerFields=ownerClientKey?localFormFields(doc.pages.find(p=>p.id===ownerClientKey)):request.ownerFields??[];
    const readOnly=request.form==='none';
    if(readOnly&&(binding.AllowAdd||binding.AllowEdit||binding.AllowDelete))throw Error('Read-only placement cannot enable mutations.');
    const formRef=request.form==='new'||readOnly?undefined:designChoice(doc,catalog,table.id,'Popup',request.form);
    let formClientKey=formRef?.clientKey;
    const formPageId=formRef?.pageId;
    const formFields=readOnly?[]:formRef?(formClientKey?localFormFields(doc.pages.find(p=>p.id===formClientKey)):request.existingFormFields??[]):request.formFields;
    if (formFields.some(id=>!eligible.some(c=>c.id===id && !owners.has(id)))) throw Error('The chosen form includes protected or incompatible fields. Choose a new form or configure Advanced.');
    if (!readOnly&&!formFields.length) throw Error('Select at least one Add/Edit field.');
    const missing=readOnly?[]:eligible.filter(c=>!owners.has(c.id) && requiredField(table,c) && !formFields.includes(c.id));
    if (missing.length) throw Error('Required create fields: '+missing.map(c=>c.label).join(', '));
    if ([...owners,...formFields].some(id=>!ownerFields.includes(id))) throw Error('The owning module CRUD form does not expose every required owner and popup field.');
    if (!formRef&&!readOnly) {const form=makeForm(names.form,table,formFields); additions.push(form); formClientKey=form.id;}
    const grid=standardGrid(table,request.gridFields,binding);
    const section: SectionNode={...makeSection({name:existing.name},0,'List'),gridSettings:grid};
    const component: PageNode={...makePage(names.component),rootKind:'Component',purpose:'Custom',primaryTableId:table.id,
      sections:[section],tabs:[],tabControl:false,layoutUnits:GRID_COLS,showInMenu:false,
      sectionComponent:{ComponentName:names.componentName,ownerClientKey,OwningModulePageID:ownerPageId,
        addEditClientKey:formClientKey,AddEditDesignPageID:formPageId}};
    additions.push(component);
    next=updateNode({...doc,pages:[...doc.pages,...additions]},existing.id,{gridSettings:{...grid,referenceOnly:true},
      relatedGrid:{...binding,ComponentDesignPageID:undefined,componentDesignClientKey:component.id,
        AddEditDesignPageID:formPageId,designClientKey:formClientKey}});
  }
  // The existing serializer remains authoritative. Validate the complete local bundle before committing it.
  serializeDesignerDocument(next);
  return next;
}
