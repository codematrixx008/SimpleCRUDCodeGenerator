import { X } from 'lucide-react';
import { BsButtonControl, useBsMessages } from 'my-bs-controls';
import { resolveAppTab } from '../../../framework/registry/moduleRegistry';
import { useOpenRecords } from '../../../framework/navigation/OpenRecordsProvider';
import { openRecordKey } from '../../../framework/navigation/openRecordLifecycle';
export function AppRecordLocations() {
  const {locations,close}=useOpenRecords(),text=useBsMessages();
  const {app,current,currentKey,items,validated}=locations;
  const list=app.parent.children.find(page=>page.kind==='list');
  return <>
    <nav className="app-breadcrumbs" aria-label={text('Breadcrumb','Breadcrumb')}>
      {list&&<BsButtonControl variant="secondary" disabled={close.busy} onClick={()=>void app.navigateTo(current.workspace,current.parentId,list.id,null)}>{text(app.parent.labelKey??app.parent.label,app.parent.label)}</BsButtonControl>}
      <span aria-current="page">{app.pageHeadings.map(level=>level.value).join(' / ')} / {text(app.leaf.labelKey??app.leaf.label,app.leaf.label)}</span>
    </nav>
    <nav className="app-record-locations" aria-label={text('OpenRecords','Open records')} aria-busy={close.busy}>
      {items.map(entry=>{const key=openRecordKey(entry),label=`${text(resolveAppTab(entry.parentId,entry.childId)?.parent.label??entry.workspace,entry.workspace)} #${entry.recordId}`;return <span className="app-record-item" key={key}>
        <BsButtonControl variant="secondary" disabled={close.busy} aria-current={key===currentKey?'true':undefined} onClick={()=>void app.urlNavigation.park(entry)}>{label}</BsButtonControl>
        <BsButtonControl variant="secondary" size="sm" aria-label={`${text('CloseRecord','Close record')} ${label}`} disabled={close.busy||!validated} onClick={()=>void close.requestClose(new Set([key]))}><X size={12}/></BsButtonControl>
      </span>;})}
      {!!items.length&&<BsButtonControl variant="secondary" size="sm" disabled={close.busy||!validated} onClick={()=>void close.requestClose(new Set(items.map(openRecordKey)))}>{text('CloseAllRecords','Close all records')}</BsButtonControl>}
      {current.recordId&&list&&<BsButtonControl variant="secondary" disabled={close.busy} onClick={()=>void app.urlNavigation.park({...current,childId:list.id,recordId:null})}>{text('KeepOpenAndList','Keep open and return to List')}</BsButtonControl>}
    </nav>
    {close.message&&<p className="app-record-close-message" role="status">{close.message}</p>}
  </>;
}
