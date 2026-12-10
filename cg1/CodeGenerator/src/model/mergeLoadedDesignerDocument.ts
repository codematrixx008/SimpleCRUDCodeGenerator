import type { Doc } from '../types/model';
import type { DesignerDocument } from '../models/designer/DesignerDocument';
import { canonicalJson } from './designerCanonicalJson';
import { deserializeDesignerDocument } from './designerDocumentDeserializer';
import { restoreDoc } from './factory';
import {synchronizeRelatedPlacements} from './relatedComponentLink';

function union<T>(left: T[], right: T[], key: (row: T) => string | number): T[] {
  const rows = new Map<string | number,T>();
  for (const list of [left,right]) {
    const seen = new Set<string | number>();
    for (const row of list) {
      const id = key(row);
      if (seen.has(id)) throw new Error(`Duplicate saved identity: ${id}`);
      seen.add(id);
      const existing = rows.get(id);
      if (existing && canonicalJson(existing) !== canonicalJson(row)) throw new Error(`Conflicting saved identity: ${id}. Reconcile the loaded design first.`);
      if (!existing) rows.set(id,row);
    }
  }
  return [...rows.values()];
}

/** Merge positive committed SQL snapshots, preserving local edits and request-local keys. */
export function mergeLoadedDesignerDocument(current: Doc, incoming: Doc): Doc {
  const right = incoming.persistence?.committed;
  if (!right || !incoming.pages.length) throw new Error('Saved design has no committed layout.');
  const positive = (id: number) => Number.isSafeInteger(id) && id > 0;
  if (right.AppPages.some(p => !positive(p.PageID) || !right.Revisions[String(p.PageID)]) ||
      right.AppLayoutMappings.some(r => !positive(r.LayoutID)) ||
      right.AppTabs.Tabs.some(r=>!positive(r.TabID)) || right.AppTabs.ChildTabs.some(r=>!positive(r.TabID)) ||
      right.AppSections.some(r=>!positive(r.SectionID)) || right.AppGrids.some(r=>!positive(r.GridID)) ||
      right.AppGridSources.some(r=>!positive(r.SourceID))) throw new Error('Invalid committed identities or revisions.');
  const roots = right.AppLayoutMappings.filter(r=>r.ParentLayoutID===null);
  if (roots.length!==right.AppPages.length || new Set(roots.map(r=>r.PageID)).size!==roots.length || right.AppPages.some(p=>!roots.some(r=>r.PageID===p.PageID))) throw new Error('Invalid saved root ownership.');
  const tabIds=[...right.AppTabs.Tabs,...right.AppTabs.ChildTabs].map(r=>r.TabID);
  if(new Set(tabIds).size!==tabIds.length)throw new Error('Duplicate TabID across parent and child definitions.');
  const left = current.persistence?.committed;
  for (const p of right.AppPages) {
    if (current.pendingPageDeletes?.includes(p.PageID)) throw new Error('This design is pending deletion. Undo deletion before opening.');
    if (left?.Revisions[String(p.PageID)] && left.Revisions[String(p.PageID)] !== right.Revisions[String(p.PageID)]) throw new Error('Saved revision changed. Reconcile before opening.');
  }
  // SQL loads use layout-N while save readback can preserve request client keys.
  const oldKeys = new Map(left?.AppLayoutMappings.map(r=>[r.LayoutID,r.ClientKey]));
  const rightMappings = right.AppLayoutMappings.map(r=>({...r,ClientKey:oldKeys.get(r.LayoutID) ?? r.ClientKey}));
  const combined: DesignerDocument = {
    SchemaVersion:3, Revisions:{...left?.Revisions,...right.Revisions},
    AppPages:union(left?.AppPages??[],right.AppPages,r=>r.PageID),
    AppTabs:{Tabs:union(left?.AppTabs.Tabs??[],right.AppTabs.Tabs,r=>r.TabID),ChildTabs:union(left?.AppTabs.ChildTabs??[],right.AppTabs.ChildTabs,r=>r.TabID)},
    AppSections:union(left?.AppSections??[],right.AppSections,r=>r.SectionID),
    AppColumns:{DbColumns:union(left?.AppColumns.DbColumns??[],right.AppColumns.DbColumns,r=>`${r.TableID}:${r.ColumnID}`)},
    AppLayoutMappings:union(left?.AppLayoutMappings??[],rightMappings,r=>r.LayoutID),
    AppLayoutProperties:union(left?.AppLayoutProperties??[],right.AppLayoutProperties,r=>r.LayoutID),
    AppGrids:union(left?.AppGrids??[],right.AppGrids,r=>r.GridID),
    AppGridColumns:union(left?.AppGridColumns??[],right.AppGridColumns,r=>`${r.GridID}:${r.ColumnID}`),
    AppGridSources:union(left?.AppGridSources??[],right.AppGridSources,r=>r.SourceID),
    ToolbarActions:union(left?.ToolbarActions??[],right.ToolbarActions,r=>`${r.ChildTabId}:${r.SectionId}:${r.ActionId}`),
  };
  const committed = deserializeDesignerDocument(combined,current.schemas.tables);
  const oldIds = new Set(left?.AppPages.map(p=>p.PageID));
  const additions = committed.pages.filter(p=>!oldIds.has(committed.persistence!.identities[p.id].entityId!));
  // Do not revive a removed page or overwrite a locally edited root. Validate
  // the entire working tree for duplicate client keys before returning it.
  const all=[...current.pages,...additions];
  if(new Set(all.map(p=>p.id)).size!==all.length)throw new Error('Conflicting local and saved design keys.');
  // Persisted order is the canonical readback order (independently saved roots
  // can share PositionIndex=0). Preserve draft order independently of tabs.
  const ordered=committed.pages.flatMap(p=>all.filter(existing=>existing.id===p.id));
  const orderedKeys=new Set(ordered.map(p=>p.id));
  let next = {...current,pages:[...ordered,...all.filter(p=>!orderedKeys.has(p.id))],persistence:committed.persistence};
  const addedKeys=new Set(additions.map(p=>p.id));
  // Existing edited component is canonical. Project it onto new host placements
  // without rewriting any previously loaded working root.
  for(const component of current.pages.filter(p=>p.rootKind==='Component'&&p.sectionComponent)){
    const synchronized=synchronizeRelatedPlacements(next,component.id);
    next={...next,pages:next.pages.map(p=>addedKeys.has(p.id)?synchronized.pages.find(x=>x.id===p.id)??p:p)};
  }
  restoreDoc(next,current.schemas.tables);
  return next;
}
