export interface SessionStatus {serverUtc:string;expiresUtc:string;absoluteExpiresUtc:string;warningBeforeSeconds:number;refreshAfterSeconds:number;canExtend:boolean}
const instant=(value:unknown)=>typeof value==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(value)&&Number.isFinite(Date.parse(value));
export function parseSessionStatus(value:unknown):SessionStatus {
  const v=value as SessionStatus|null;
  if(!v||!instant(v.serverUtc)||!instant(v.expiresUtc)||!instant(v.absoluteExpiresUtc)||Date.parse(v.expiresUtc)>Date.parse(v.absoluteExpiresUtc)
    ||!Number.isInteger(v.warningBeforeSeconds)||v.warningBeforeSeconds<1||v.warningBeforeSeconds>3600
    ||!Number.isInteger(v.refreshAfterSeconds)||v.refreshAfterSeconds<1||v.refreshAfterSeconds>300||typeof v.canExtend!=='boolean')throw Error('Invalid session timing response.');
  return v;
}
export function remainingSessionSeconds(snapshot:SessionStatus,receivedAt:number,now:number):number {
  return Math.max(0,Math.ceil((Date.parse(snapshot.expiresUtc)-Date.parse(snapshot.serverUtc))/1000-Math.max(0,now-receivedAt)/1000));
}
