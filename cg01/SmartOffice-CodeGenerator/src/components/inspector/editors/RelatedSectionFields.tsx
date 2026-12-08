import type { TableSchemaItem } from '../../../types/model';
import { isSystemColumn, ownerIds, requiredField, writableField } from '../../../model/relatedSectionSetup';
import type { SectionGridDraft } from '../../../model/sectionGridBinding';
import { Panel } from '../shared';
import { useState } from 'react';

export default function RelatedSectionFields({table,binding,grid,form,onGrid,onForm,formLocked,readOnly,onEdit}: {
  table:TableSchemaItem;binding:SectionGridDraft;grid:number[];form:number[];onGrid:(ids:number[])=>void;onForm:(ids:number[])=>void;
  formLocked?:boolean;readOnly?:boolean;onEdit?:(id:number)=>void;
}) {
  const [query,setQuery]=useState('');
  const owners=ownerIds(binding);
  const toggle=(ids:number[],id:number,checked:boolean)=>checked?[...new Set([...ids,id])]:ids.filter(x=>x!==id);
  return <Panel title="Grid / Add/Edit fields">
    <input type="search" className="text-input" aria-label="Filter related fields" placeholder="Filter fields…" value={query} onChange={e=>setQuery(e.target.value)}/>
    <table className="drd-fields"><thead><tr><th>Field</th><th>Grid</th><th>Form</th><th> </th></tr></thead><tbody>
      {table.columns.filter(c=>`${c.name} ${c.label}`.toLowerCase().includes(query.toLowerCase())).map(c=>{
        const owner=owners.has(c.id), system=isSystemColumn(table,c), required=requiredField(table,c)&&!owner;
        const protectedField=owner||system||c.metadata?.isHidden===true;
        return <tr key={c.id}><td title={c.name}>{c.label}{owner?<small>Owner (auto)</small>:system?<small>System</small>:required?<small>Required</small>:null}</td>
          <td><input type="checkbox" aria-label={`${c.label} grid`} checked={grid.includes(c.id)} disabled={readOnly||protectedField} onChange={e=>onGrid(toggle(grid,c.id,e.target.checked))}/></td>
          <td><input type="checkbox" aria-label={`${c.label} form`} checked={form.includes(c.id)} disabled={readOnly||formLocked||protectedField||required||!writableField(table,c)} onChange={e=>onForm(toggle(form,c.id,e.target.checked))}/></td>
          <td>{onEdit&&c.metadata&&<button type="button" className="icon-mini" title={`Edit global ${c.label} metadata`} aria-label={`Edit global ${c.label} metadata`} onClick={()=>onEdit(c.id)}>⋯</button>}</td></tr>;
      })}
    </tbody></table>
    <p className="muted small">{grid.length} grid · {form.length} form fields. Owner and primary key identities are retained in the GridID contract; owner values come from the host.</p>
  </Panel>;
}
