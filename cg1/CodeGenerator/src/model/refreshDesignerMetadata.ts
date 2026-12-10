import type { ControlNode, Doc, SectionNode, TableSchema } from '../types/model';

/** Rebase derived field metadata without touching layout identities, geometry or committed SQL receipts. */
export function refreshDesignerMetadata(doc:Doc,tables:TableSchema):Doc {
  const old=doc.schemas.tables.tables;
  const control=(c:ControlNode):ControlNode=>{
    if(c.columnId==null||c.tableId==null)return c;
    const table=tables.tables.find(t=>t.id===c.tableId);
    const field=table?.columns.find(x=>x.id===c.columnId);
    if(!table||!field)return c; // keep broken reference visible; existing serializer reports it.
    const previous=old.find(t=>t.id===c.tableId)?.columns.find(x=>x.id===c.columnId);
    return {...c,table:table.name,name:field.name,field:field.name,dataType:field.type,
      label:previous&&c.label===previous.label?field.label:c.label};
  };
  const section=(s:SectionNode):SectionNode=>({...s,controls:s.controls.map(control)});
  return {...doc,schemas:{...doc.schemas,tables},pages:doc.pages.map(p=>({...p,sections:p.sections?.map(section),
    tabs:p.tabs.map(t=>({...t,children:t.children.map(c=>({...c,sections:c.sections.map(section),
      ...(c.pageList?.schema?{pageList:{...c.pageList,schema:tables.tables.find(x=>x.id===c.pageList?.schema?.id)??c.pageList.schema}}:{})}))}))}))};
}
