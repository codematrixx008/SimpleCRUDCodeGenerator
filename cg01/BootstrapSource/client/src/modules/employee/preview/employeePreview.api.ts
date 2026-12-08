import { responseFailure, failureMessage } from '../../../framework/data/api/apiFailure';
import { accountFetch } from '../../../framework/userContext/accountSession';
import type { RecordPreviewProvider } from './employeePreview.types';
import type { RecordPreviewQueryArgs } from './employeePreview.types';
import { validateRecordPreview } from './employeePreview.validation';
export class RecordPreviewHttpError extends Error {
  constructor(public status:number, public code:string, message:string,public traceId?:string){super(message);}
}
export function previewUrl(args: RecordPreviewQueryArgs, bases:{baseUrl:string}):string {
  const base=bases.baseUrl;
  const params=new URLSearchParams({view:args.previewKey});
  return `${base.replace(/\/+$/,'')}/record-previews/${encodeURIComponent(args.module)}/${encodeURIComponent(args.recordId)}?${params}`;
}
export function createRecordPreviewHttp(bases:{baseUrl:string}, fetcher:typeof fetch=accountFetch):RecordPreviewProvider {
  async function getJson(url:string,options?:{signal?:AbortSignal;headers?:Record<string,string>}):Promise<unknown>{
    const controller=new AbortController();
    const abort=()=>controller.abort();
    options?.signal?.addEventListener('abort',abort,{once:true});
    if(options?.signal?.aborted)controller.abort();
    let timedOut = false;
    const timeout=setTimeout(() => { timedOut = true; abort(); },15000);
    try{
      const response=await fetcher(url,{signal:controller.signal,credentials:'same-origin',headers:options?.headers});
      const raw=await response.text();
      if(raw.length>65536)throw new RecordPreviewHttpError(502,'BAD_RESPONSE','Invalid preview response');
      let value:unknown;try{value=JSON.parse(raw);}catch{throw new RecordPreviewHttpError(502,'BAD_RESPONSE','Invalid preview response');}
      if(!response.ok){
        const problem=value as {code?:unknown};
        const message=response.status===404?'Preview details unavailable.':response.status===401?'Sign in to view this preview.':response.status===403?'Preview access denied.':'Preview could not be loaded.';
        const failure = await responseFailure(response, value);
        throw new RecordPreviewHttpError(response.status,typeof problem?.code==='string'?problem.code:'HTTP_ERROR',failureMessage({ ...failure, message }),failure.traceId);
      }
      return value;
    } catch(error) {
      if (timedOut) throw Object.assign(new Error('The preview request timed out.'), {category: 'timeout'});
      throw error;
    } finally{clearTimeout(timeout);options?.signal?.removeEventListener('abort',abort);}
  }
  return {
    async getPreview(args,options){const value=await getJson(previewUrl(args,bases),options);try{return validateRecordPreview(value,args);}catch{throw new RecordPreviewHttpError(502,'BAD_RESPONSE','Invalid preview response');}},
  };
}
