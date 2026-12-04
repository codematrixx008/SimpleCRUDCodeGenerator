import { useEffect, useState } from 'react';
import { designerApi } from '../../../api/designerApi';
import { dependencyRoles, type SectionDependency } from '../../../model/sectionDependencies';
import type { SectionContextBinding } from '../../../model/sectionContextBinding';
import { defaultSectionComponentName } from '../../../model/sectionComponentIdentity';
import type { DesignerPage } from '../../../models/designer/DesignerDocument';
import type { PageNode } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import { Panel, Row } from '../shared';

export default function SectionComponentEditor({ page, api }: {page: PageNode; api: EditorApi}) {
  const [catalog, setCatalog] = useState<DesignerPage[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    designerApi.designs().then(rows => { if (active) setCatalog(rows); }).catch(() => { if (active) setError('Saved designs could not be loaded.'); });
    return () => { active = false; };
  }, []);
  const component = page.sectionComponent;
  if (!component && !(page.purpose === 'Custom' && page.sections?.length === 1 && page.sections[0].sectionType === 'List')) return null;
  if (!component) return <Panel title="Reusable SectionList"><button type="button" className="btn sm" onClick={() => api.update(page.id, {
    sectionComponent: { ComponentName: defaultSectionComponentName(page.sections?.[0]?.name || page.name) },
  })}>Set up reusable SectionList</button></Panel>;
  const ownerChoices = catalog.filter(p => p.IsActive && p.LayoutType === 'Page' && p.PrimaryTableID === page.primaryTableId);
  const ownerDrafts = api.doc.pages.filter(p => (p.rootKind ?? 'Page') === 'Page' && p.primaryTableId === page.primaryTableId && !api.doc.persistence?.identities[p.id]);
  const formChoices = catalog.filter(p => p.IsActive && p.LayoutType === 'Popup' && p.DesignPurpose === 'AddEdit' && p.PrimaryTableID === page.primaryTableId);
  const formDrafts = api.doc.pages.filter(p => p.rootKind === 'Popup' && p.purpose === 'AddEdit' && p.primaryTableId === page.primaryTableId && !api.doc.persistence?.identities[p.id]);
  const ownerValue = component.ownerClientKey ? `draft:${component.ownerClientKey}` : String(component.OwningModulePageID ?? '');
  const formValue = component.addEditClientKey ? `draft:${component.addEditClientKey}` : String(component.AddEditDesignPageID ?? '');
  const owner = ownerChoices.find(p => p.PageID === component.OwningModulePageID);
  const draftOwner = ownerDrafts.find(p => p.id === component.ownerClientKey);
  // For a draft the persisted PageKey will be assigned by the existing serializer.
  const path = owner ? `modules/${owner.PageKey}/sections/${component.ComponentName}.tsx` : undefined;
  const update = (patch: Partial<NonNullable<PageNode['sectionComponent']>>) => api.update(page.id, { sectionComponent: { ...component, ...patch } });
  return <Panel title="Reusable SectionList">
    <Row label="Component Name"><input className="text-input" aria-label="Component Name" value={component.ComponentName} onChange={e => update({ComponentName:e.target.value})}/></Row>
    <Row label="Owning Module"><select className="select" aria-label="Owning Module" value={ownerValue} onChange={e=>update({ownerClientKey:e.target.value.startsWith('draft:')?e.target.value.slice(6):undefined,OwningModulePageID:e.target.value&&!e.target.value.startsWith('draft:')?Number(e.target.value):undefined})}>
      <option value="">Select module</option>
      {ownerValue&&!owner&&!draftOwner&&<option value={ownerValue}>Design {ownerValue} (verify on save)</option>}
      {ownerChoices.map(p=><option key={p.PageID} value={p.PageID}>{p.PageName}</option>)}
      {ownerDrafts.map(p=><option key={p.id} value={`draft:${p.id}`}>{p.name} (draft)</option>)}
    </select></Row>
    <Row label="Add/Edit Form"><select className="select" aria-label="Canonical Add/Edit Form" value={formValue} onChange={e=>update({addEditClientKey:e.target.value.startsWith('draft:')?e.target.value.slice(6):undefined,AddEditDesignPageID:e.target.value&&!e.target.value.startsWith('draft:')?Number(e.target.value):undefined})}>
      <option value="">None</option>
      {formValue&&!formChoices.some(p=>String(p.PageID)===formValue)&&!formDrafts.some(p=>`draft:${p.id}`===formValue)&&<option value={formValue}>Design {formValue} (verify on save)</option>}
      {formChoices.map(p=><option key={p.PageID} value={p.PageID}>{p.PageName}</option>)}
      {formDrafts.map(p=><option key={p.id} value={`draft:${p.id}`}>{p.name} (draft)</option>)}
    </select></Row>
    {page.sections?.[0]?.gridSettings?.executionMode === 'Specialized' && <>
      {(component.ContextBindings ?? []).map((binding, index) => {
        const edit = (patch: Partial<SectionContextBinding>) => update({ContextBindings: (component.ContextBindings ?? []).map((b,i)=>i===index?{...b,...patch}:b)});
        return <div key={index}>
          <Row label="Context name"><input className="text-input" value={binding.Name} onChange={e=>edit({Name:e.target.value})}/></Row>
          <Row label="Value source"><select className="select" value={binding.ValueSource} onChange={e=>edit({ValueSource:e.target.value as SectionContextBinding['ValueSource'], ...(e.target.value==='ResolvedOwnerTypeId'?{ValueType:'Int32' as const}:{})})}><option>ParentKey</option><option>ResolvedOwnerTypeId</option></select></Row>
          <Row label="Wire type"><select className="select" value={binding.ValueType} disabled={binding.ValueSource==='ResolvedOwnerTypeId'} onChange={e=>edit({ValueType:e.target.value as SectionContextBinding['ValueType']})}><option>Int32</option><option>String</option></select></Row>
          <button className="btn sm" type="button" onClick={()=>update({ContextBindings:(component.ContextBindings??[]).filter((_,i)=>i!==index)})}>Remove binding</button>
        </div>;
      })}
      <button className="btn sm" type="button" disabled={(component.ContextBindings?.length??0)>=16} onClick={()=>update({ContextBindings:[...(component.ContextBindings??[]),{Name:'',ValueSource:'ParentKey',ValueType:'Int32'}]})}>Add context binding</button>
    </>}
    {page.sections?.[0]?.gridSettings?.executionMode === 'Specialized' && <>
      {(component.Dependencies ?? []).map((d,index)=>{
        const change=(patch:Partial<SectionDependency>)=>update({Dependencies:(component.Dependencies??[]).map((v,i)=>i===index?{...v,...patch}:v)});
        const columns=api.doc.schemas.tables.tables.find(t=>t.id===page.primaryTableId)?.columns??[];
        return <div key={index}>
          <Row label="Dependency role"><select className="select" value={d.Role} onChange={e=>change({Role:e.target.value as SectionDependency['Role']})}>{dependencyRoles.map(role=><option key={role}>{role}</option>)}</select></Row>
          <Row label="Module-relative path"><input className="text-input" value={d.Path} onChange={e=>change({Path:e.target.value})}/></Row>
          {d.Role==='Stylesheet'?<Row label="CSS prefix"><input className="text-input" value={d.CssPrefix??''} onChange={e=>change({CssPrefix:e.target.value})}/></Row>:<Row label="Export"><input className="text-input" value={d.Export??''} onChange={e=>change({Export:e.target.value})}/></Row>}
          {d.Role==='EmptyValues'&&<>
            <Row label="Owner field"><select className="select" value={d.OwnerColumnID??''} onChange={e=>change({OwnerColumnID:Number(e.target.value)||undefined})}><option value="">Select</option>{columns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Row>
            <Row label="Owner type field"><select className="select" value={d.OwnerTypeColumnID??''} onChange={e=>change({OwnerTypeColumnID:Number(e.target.value)||undefined})}><option value="">None</option>{columns.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Row>
          </>}
          {d.Role==='DeleteMutation'&&<Row label="Delete owner argument"><input className="text-input" value={d.OwnerArgument??''} onChange={e=>change({OwnerArgument:e.target.value})}/></Row>}
          <button className="btn sm" type="button" onClick={()=>update({Dependencies:(component.Dependencies??[]).filter((_,i)=>i!==index)})}>Remove dependency</button>
        </div>;
      })}
      <button className="btn sm" type="button" disabled={(component.Dependencies?.length??0)>=10} onClick={()=>update({Dependencies:[...(component.Dependencies??[]),{Role:dependencyRoles.find(role=>!component.Dependencies?.some(d=>d.Role===role))??'FormHook',Path:''}]})}>Add dependency</button>
    </>}
    <Row label="Generated Path"><span>{path ?? 'Available after owning module is saved'}</span></Row>
    {error && <div role="alert">{error}</div>}
  </Panel>;
}
