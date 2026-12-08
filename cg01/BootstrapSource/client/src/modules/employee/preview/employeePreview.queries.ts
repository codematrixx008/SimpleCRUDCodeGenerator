import {previewRecordTag} from './employeePreview.tags';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { appApi } from '../../../framework/data/api/appApi';
import { getAccountUserId, getAccountSessionRevision } from '../../../framework/userContext/accountSession';
import { createRecordPreviewHttp, RecordPreviewHttpError } from './employeePreview.api';
import type { BsRecordPreviewDocument, RecordPreviewQueryArgs } from './employeePreview.types';
import { recordPreviewUserScope } from '../../../app/preview/previewScope';
import type { AppDataContext } from '../../../framework/data/api/contracts';
export {previewRecordTag} from './employeePreview.tags';
export const recordPreviewApi=appApi.injectEndpoints({
  endpoints:builder=>({getRecordPreview:builder.query<BsRecordPreviewDocument,RecordPreviewQueryArgs>({
    keepUnusedDataFor:60,
    async queryFn(args,api){
      const state=api.getState() as {dataContext:AppDataContext};
      if(args.userScopeKey!==recordPreviewUserScope(state.dataContext.baseUrl,state.dataContext.scopeKey,getAccountUserId(),getAccountSessionRevision()))return {error:{status:403,data:{code:'SCOPE_CHANGED'}}};
      try {
        const data = await createRecordPreviewHttp({baseUrl:state.dataContext.baseUrl}).getPreview(args,{signal:api.signal,headers:{'X-App-Scope':state.dataContext.scopeKey}});
        const current = (api.getState() as {dataContext:AppDataContext}).dataContext;
        if (args.userScopeKey !== recordPreviewUserScope(current.baseUrl,current.scopeKey,getAccountUserId(),getAccountSessionRevision()))
          return {error:{status:403,data:{code:'SCOPE_CHANGED'}}};
        return {data};
      }
      catch(error){
        const normalized:FetchBaseQueryError=error instanceof RecordPreviewHttpError ? {status:error.status,data:{code:error.code,message:error.message}} : {status:'FETCH_ERROR',error:error instanceof Error?error.message:'Preview could not be loaded'};
        return {error:normalized};
      }
    },
    providesTags:(_data,_error,args)=>[previewRecordTag(args.module,args.recordId)],
  })}),overrideExisting:false,
});
export const {useGetRecordPreviewQuery}=recordPreviewApi;
