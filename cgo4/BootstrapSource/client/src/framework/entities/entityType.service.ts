import { responseFailure, apiFailureError } from '../data/api/apiFailure';
import { accountFetch } from '../userContext/accountSession';
import { employeeEnvironment } from '../../app/config/runtimeEnv';
import type {EntityOwnerChoice,EntityTypeEntity} from './EntityTypeModel';
const apiBase=employeeEnvironment.employeeGridApiUrl;
async function fetchEntity<T>(suffix:string,signal?:AbortSignal):Promise<T>{
 const response=await accountFetch(`${apiBase}/entity-types${suffix}`,{signal});
 if (!response.ok) throw apiFailureError(await responseFailure(response));
 return response.json() as Promise<T>;
}
export const EntityTypeService={
 list:(signal?:AbortSignal)=>fetchEntity<EntityTypeEntity[]>('',signal),
 owners:(typeId:number,signal?:AbortSignal)=>fetchEntity<EntityOwnerChoice[]>(`/${typeId}/owners`,signal),
 /** Resolve by durable master code, never guess numeric IDs on the client. */
 async requireByCode(code:string,signal?:AbortSignal){
  const record=(await EntityTypeService.list(signal)).find(t=>t.entityTypeCode===code&&t.isActive);
  if(!record)throw Error(`Active entity type ${code} not registered`);
  return record;
 },
};
