import './BsFormErrorSummary.css';
import { useContext,useSyncExternalStore } from 'react';
import { BsFormContext } from '../../forms/BsFormContext';
const emptySubscribe=()=>()=>{};
const emptySnapshot=()=>0;
export function BsFormErrorSummary({showOn='submit',onNavigate,className='bs-form-error-summary'}:{
  showOn?:'submit'|'change'|'always';onNavigate?:(field:string)=>void;className?:string;
}){
  const form=useContext(BsFormContext)?.form;
  useSyncExternalStore(form?.subscribe??emptySubscribe,form?.getSnapshot??emptySnapshot,form?.getSnapshot??emptySnapshot);
  if(!form||!form.errorList.length||showOn==='submit'&&!form.attempted||showOn==='change'&&!form.changed)return null;
  return <div className={className} role="alert"><ul>
    {form.errorList.map(issue=><li key={issue.id}>
      {issue.field?<button type="button" onClick={()=>{if(onNavigate)onNavigate(issue.field!);else void form.revealField(issue.field!);}}>{issue.message}</button>:issue.message}
    </li>)}
  </ul></div>;
}
