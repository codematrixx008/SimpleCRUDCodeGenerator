import { useState } from 'react';
import { BsButtonControl, BsDialogBox, useBsMessages } from 'my-bs-controls';
import type { CloseDecision } from '../../../framework/navigation/openRecordLifecycle';
import type { CloseRecordChoice } from '../../../framework/navigation/useCloseOpenRecords';
export function AppCloseRecordsDialog({records,onResolve}:{records:CloseRecordChoice[];onResolve:(result:Record<string,CloseDecision>|null)=>void}) {
  const t=useBsMessages();
  const [decisions,setDecisions]=useState<Record<string,CloseDecision>>(()=>Object.fromEntries(records.map(r=>[r.key,'save'])));
  return <BsDialogBox isOpen manageFocus panelClassName="app-close-records-dialog" title={t('CloseDirtyRecords','Close records with unsaved changes')} message="" buttonConfig={[]}
    onClose={()=>onResolve(null)} onCancel={()=>onResolve(null)} onConfirm={()=>onResolve(decisions)} footerContent={null}>
    <p>{t('CloseSaveNotice','Successful saves remain saved if a later record cannot close.')}</p>
    {records.map(record=><div key={record.key} className="app-close-record-choice" role="group" aria-label={record.label}>
      <span>{record.label}</span>
      {(['save','discard'] as const).map(choice=><BsButtonControl key={choice} variant={decisions[record.key]===choice?'primary':'secondary'}
        aria-pressed={decisions[record.key]===choice} onClick={()=>setDecisions(old=>({...old,[record.key]:choice}))}>
        {choice==='save'?t('Save','Save'):t('Discard','Discard')}
      </BsButtonControl>)}
    </div>)}
    <div className="app-close-record-actions"><BsButtonControl variant="secondary" onClick={()=>onResolve(null)}>{t('Cancel','Cancel')}</BsButtonControl>
      <BsButtonControl variant="primary" onClick={()=>onResolve(decisions)}>{t('CloseChosenRecords','Close records')}</BsButtonControl></div>
  </BsDialogBox>;
}
