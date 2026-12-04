import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthProvider';
import { readSessionStatus } from './sessionStatusApi';
import { parseSessionStatus, remainingSessionSeconds, type SessionStatus } from './sessionStatus';
import { getAccountSessionRevision, SESSION_TIMING_EVENT } from '../../framework/userContext/accountSession';
export function useSessionExpiryWarning() {
  const {account}=useAuth();
  const [timing,setTiming]=useState<{snapshot:SessionStatus;at:number}|null>(null),[now,setNow]=useState(()=>performance.now());
  const [busy,setBusy]=useState(false),[error,setError]=useState(false);
  const request=useRef<AbortController|null>(null),sequence=useRef(0),expiryProbe=useRef('');
  const timingRef=useRef(timing);timingRef.current=timing;
  const accept=useCallback((snapshot:SessionStatus)=>{const value={snapshot,at:performance.now()};timingRef.current=value;setTiming(value);setNow(value.at);setError(false);},[]);
  const refresh=useCallback(async(extend=false)=>{
    if(!account||request.current)return;
    const generation=++sequence.current,revision=getAccountSessionRevision(),abort=new AbortController();request.current=abort;setBusy(true);
    const timeout=setTimeout(()=>abort.abort(),15000);
    try{const snapshot=await readSessionStatus(abort.signal,extend);if(generation===sequence.current&&revision===getAccountSessionRevision())accept(snapshot);}
    catch{if(generation===sequence.current&&revision===getAccountSessionRevision())setError(true);}
    finally{clearTimeout(timeout);if(generation===sequence.current){request.current=null;setBusy(false);}}
  },[account?.userId,accept]);
  useEffect(()=>{
    setTiming(null);timingRef.current=null;setError(false);expiryProbe.current='';
    if(!account)return;
    void refresh();
    const visible=()=>{if(document.visibilityState==='visible'){expiryProbe.current='';void refresh();}};
    const timer=setInterval(()=>{
      if(document.visibilityState!=='visible')return;
      const at=performance.now();setNow(at);const current=timingRef.current;
      if(!current)return;
      if(at-current.at>=current.snapshot.refreshAfterSeconds*1000)void refresh();
      if(remainingSessionSeconds(current.snapshot,current.at,at)===0&&expiryProbe.current!==current.snapshot.expiresUtc){expiryProbe.current=current.snapshot.expiresUtc;void refresh();}
    },1000);
    const hint=(event:Event)=>{
      const detail=(event as CustomEvent).detail,current=timingRef.current;
      if(!current||detail?.revision!==getAccountSessionRevision())return;
      try{const next=parseSessionStatus({...current.snapshot,...detail.timing,canExtend:detail.timing?.expiresUtc>current.snapshot.expiresUtc?false:current.snapshot.canExtend});accept(next);}catch{/* An invalid hint never changes session authority. */}
    };
    document.addEventListener('visibilitychange',visible);window.addEventListener(SESSION_TIMING_EVENT,hint);
    return()=>{sequence.current++;request.current?.abort();request.current=null;clearInterval(timer);document.removeEventListener('visibilitychange',visible);window.removeEventListener(SESSION_TIMING_EVENT,hint);};
  },[account?.userId,refresh,accept]);
  const remaining=timing?remainingSessionSeconds(timing.snapshot,timing.at,now):null;
  return{visible:!!account&&(error||remaining!==null&&remaining<=timing!.snapshot.warningBeforeSeconds),remaining,busy,error,
    canExtend:!!timing?.snapshot.canExtend&&remaining!==null&&remaining>0,refresh};
}
