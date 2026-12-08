/** One host owns dwell/exit timers. No timer or data access lives in a grid cell. */
export function createPreviewIntentController<T extends {key:string;anchor:HTMLElement}>(options:{open:(candidate:T)=>void;close:()=>void;setTimer?:(fn:()=>void,ms:number)=>unknown;clearTimer?:(id:unknown)=>void;openMs?:number;closeMs?:number}){
 const set=options.setTimer??((fn,ms)=>setTimeout(fn,ms));
 const clear=options.clearTimer??(id=>clearTimeout(id as ReturnType<typeof setTimeout>));
 let opening:unknown,closing:unknown,pending:T|null=null,active:string|null=null,pinned=false,inside=false;
 const cancelOpen=()=>{if(opening!==undefined)clear(opening);opening=undefined;pending=null;};
 const cancelClose=()=>{if(closing!==undefined)clear(closing);closing=undefined;};
 const scheduleClose=()=>{cancelClose();if(active&&!pinned&&!inside)closing=set(()=>{active=null;options.close();},options.closeMs??180);};
 return {
  enter(candidate:T){if(pinned)return;cancelOpen();cancelClose();if(active===candidate.key)return;pending=candidate;opening=set(()=>{opening=undefined;const next=pending;pending=null;if(next?.anchor.isConnected){active=next.key;options.open(next);}},options.openMs??450);},
  leave(key:string,navigate=false){if(pending?.key===key)cancelOpen();if(navigate){cancelOpen();cancelClose();if(active===key){active=null;options.close();}return;}if(active===key)scheduleClose();},
  popupEnter(){inside=true;cancelClose();},popupLeave(){inside=false;scheduleClose();},
  cancelPending(predicate:(candidate:T)=>boolean){if(pending&&predicate(pending))cancelOpen();},
  pin(){cancelOpen();cancelClose();pinned=true;},
  reset(){cancelOpen();cancelClose();pending=null;active=null;pinned=false;inside=false;},
 };
}
