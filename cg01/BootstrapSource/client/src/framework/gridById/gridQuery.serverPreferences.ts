import type { GridChooserPreference } from 'my-bs-controls/enterprise-grid';
import { accountFetch, getAccountUserId, getAccountSessionRevision, SESSION_EXPIRED_EVENT } from '../userContext/accountSession';
import { employeeGridApiBase } from './gridQuery.provider';
import { responseFailure, apiFailureError } from '../data/api/apiFailure';

interface PreferenceResponse {
  GridId:number;UserId:number|null;Source:'default'|'user';SchemaVersion:number;
  Reconciled:boolean;OverrideVersion:string|null;Preference:GridChooserPreference;
}
const versions=new Map<string,string|null>();
const lastKnown=new Map<string,GridChooserPreference>();
const operations = new Map<string, Promise<void>>();
const namespace=(gridId:number)=>`${getAccountUserId()}:${gridId}`;

async function request<T>(path:string,method:string,body?:object,version?:string|null,base=employeeGridApiBase):Promise<T>{
  const personal = /^\/grids\/103[3-6]\/preferences$/.test(path);
  const user = getAccountUserId();
  const revision = getAccountSessionRevision();
  const current = () => user === getAccountUserId() && revision === getAccountSessionRevision();
  const response=await accountFetch(`${base}${path}`,{
    method,
    headers:{...(personal ? {'X-Notification-Account':String(user)} : {}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...(version?{'If-Match':`"${version}"`}:{})},
    ...(body!==undefined?{body:JSON.stringify(body)}:{}),
  });
  if (!current()) throw new DOMException('Session changed', 'AbortError');
  const data=await response.json().catch(()=>null) as ({Code?:string;Message?:string}&T)|null;
  if (!current()) throw new DOMException('Session changed', 'AbortError');
  if (!response.ok) {
    const failure=await responseFailure(response,data);
    if (personal && current() && failure.code === 'NOTIFICATION_ACCOUNT_CHANGED')
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    throw apiFailureError(failure);
  }
  if(!data)throw Error('Empty GridId preferences response');
  return data;
}
function remember(response:PreferenceResponse, gridId:number, userId:number):GridChooserPreference|null{
  if (response.GridId !== gridId || response.UserId !== userId || getAccountUserId() !== userId)
    throw Error('Grid chooser preference response does not match the requested user and GridId');
  const key=`${userId}:${gridId}`;versions.set(key,response.OverrideVersion);
  lastKnown.set(key,response.Preference);
  return response.Source==='user'?response.Preference:null;
}
export function cachedGridWidths(gridId:number):Record<string,number>{
  return lastKnown.get(namespace(gridId))?.Widths??{};
}
export function clearGridPreferenceCache(): void {
  versions.clear();
  lastKnown.clear();
}
/** Serialize preference operations for the same account, session and GridId. */
function runPreferenceOperation<T>(gridId:number, operation:(userId:number)=>Promise<T>):Promise<T> {
  const userId = getAccountUserId();
  const revision = getAccountSessionRevision();
  const key = `${userId}:${revision}:${gridId}`;
  const pending = (operations.get(key) ?? Promise.resolve()).then(() => {
    if (getAccountUserId() !== userId || getAccountSessionRevision() !== revision)
      throw new DOMException('Session changed', 'AbortError');
    return operation(userId);
  });
  const tail = pending.then(() => {}, () => {});
  operations.set(key, tail);
  void tail.then(() => { if (operations.get(key) === tail) operations.delete(key); });
  return pending;
}
export function loadGridPreference(gridId:number):Promise<GridChooserPreference|null>{
  return runPreferenceOperation(gridId, async userId => remember(await request<PreferenceResponse>(`/grids/${gridId}/preferences`,'GET',undefined,undefined,employeeGridApiBase), gridId,userId));
}
export function saveGridPreference(gridId:number,preference:GridChooserPreference):Promise<void>{
  return runPreferenceOperation(gridId, async userId => {
    remember(await request<PreferenceResponse>(`/grids/${gridId}/preferences`,'PUT',{
      VisibleColumnIds:preference.VisibleColumnIds,Widths:preference.Widths??{},
    },versions.get(`${userId}:${gridId}`),employeeGridApiBase),gridId,userId);
  });
}
export function resetGridPreference(gridId:number):Promise<void>{
  return runPreferenceOperation(gridId, async userId => {
    remember(await request<PreferenceResponse>(`/grids/${gridId}/preferences`,'DELETE',undefined,
      versions.get(`${userId}:${gridId}`),employeeGridApiBase),gridId,userId);
  });
}
