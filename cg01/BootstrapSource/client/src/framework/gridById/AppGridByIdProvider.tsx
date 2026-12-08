import { useMemo, type ReactNode } from 'react';
import { BsGridByIdProvider, type BsGridByIdClient } from 'my-bs-controls/enterprise-grid';
import { useAppSelector, useAppStore } from '../state/hooks';
import { gridByIdApi } from './gridQuery.queries';
import { GridQueryProvider } from './gridQuery.provider';
import { cachedGridWidths, loadGridPreference, saveGridPreference, resetGridPreference } from './gridQuery.serverPreferences';
import { getAccountUserId, getAccountSessionRevision } from '../userContext/accountSession';
import { fromNumericSchema, toNumericRequest, toNumericDistinctRequest, toNumericExportRequest } from './gridQuery.mapping';

/** Shared approved GridId binding. SQL owns List schema/query and user preferences. */
export function AppGridByIdProvider({children}:{children:ReactNode}){
  const store=useAppStore();
  const timeZone = useAppSelector(state => state.preferences.dateTime.timeZone);
  const scopeKey = useAppSelector(state => state.dataContext.scopeKey);
  const accountId = getAccountUserId();
  const revision = getAccountSessionRevision();
  const assertCurrent = () => {
    if (getAccountUserId() !== accountId || getAccountSessionRevision() !== revision || store.getState().dataContext.scopeKey !== scopeKey)
      throw new DOMException('Grid account changed', 'AbortError');
  };
  const client=useMemo<BsGridByIdClient>(()=>({
    serverManagedDefaults:true,
    configurationKey: JSON.stringify([accountId, revision, scopeKey]),
    async getSchema(gridId,signal,selectedIds,contextIds){
      assertCurrent();
      const response=await GridQueryProvider.query(toNumericRequest(Number(gridId),{
        page:0,pageSize:1,sort:[],filters:{columns:{},advanced:{id:'root',combinator:'and',rules:[]}},search:'',
      },true,selectedIds,contextIds),signal);
      assertCurrent();
      if(!response.Schema)throw Error('GridId server returned no Schema');
      const schema=fromNumericSchema(response.Schema);
      const widths=selectedIds ? {} : cachedGridWidths(Number(gridId));
      return {...schema,columns:schema.columns.map(column=>({
        ...column,...(widths[column.id]!==undefined?{width:widths[column.id]}:{}),
      })),schemaVersion:response.SchemaVersion,
        exportCapabilities: response.ExportCapabilities ? { dateRangeLabel: response.ExportCapabilities.DateRangeLabel, formats: response.ExportCapabilities.Formats,
          allowSelected: response.ExportCapabilities.AllowSelected, allowAllMatching: response.ExportCapabilities.AllowAllMatching } : undefined,
      };
    },
    async loadPage(gridId,request,selectedIds,contextIds,_scopeMode,rowIdField){
      assertCurrent();
      if (Number(gridId) >= 1033 && Number(gridId) <= 1041) {
        const result = await GridQueryProvider.query({ ...toNumericRequest(Number(gridId),request,false,selectedIds,contextIds), TimeZone: timeZone }, request.signal, Number(rowIdField));
        assertCurrent();
        return { rows: result.Data.Rows, totalCount: result.Data.TotalCount,
          hasMore: result.Data.PageNumber < result.Data.TotalPages, schemaVersion: result.SchemaVersion };
      }
      const pending=store.dispatch(gridByIdApi.endpoints.getNumericGridPage.initiate({
        userId:getAccountUserId(),scopeKey:store.getState().dataContext.scopeKey,
        request:{ ...toNumericRequest(Number(gridId),request,false,selectedIds,contextIds), TimeZone: timeZone },
        // Loaded GridId schema identifies the row key even when page requests omit Schema.
        rowIdColumnId: rowIdField === undefined ? undefined : Number(rowIdField),
      },{subscribe:false,forceRefetch:request.refreshToken!==undefined&&request.refreshToken>0}));
      const result=await new Promise<Awaited<ReturnType<typeof pending.unwrap>>>((resolve,reject)=>{
        let done=false;
        const finish=(callback:()=>void)=>{if(done)return;done=true;request.signal.removeEventListener('abort',abort);pending.unsubscribe();callback();};
        const abort=()=>finish(()=>reject(new DOMException('Grid request cancelled','AbortError')));
        request.signal.addEventListener('abort',abort,{once:true});
        if(request.signal.aborted){abort();return;}
        void pending.unwrap().then(data=>finish(()=>resolve(data)),error=>finish(()=>reject(error)));
      });
      assertCurrent();
      return {rows:result.Data.Rows,totalCount:result.Data.TotalCount,
        hasMore:result.Data.PageNumber<result.Data.TotalPages,schemaVersion:result.SchemaVersion};
    },
    loadDistinctValues:(gridId,request,selectedIds,contextIds)=>GridQueryProvider.distinct({ ...toNumericDistinctRequest(Number(gridId),request,selectedIds,contextIds), TimeZone: timeZone },request.signal),
    exportRows:(gridId,request,selectedIds,contextIds)=>{
      const prepared=toNumericExportRequest(Number(gridId),request,selectedIds,contextIds);
      // Explicit visible order is taken from the active grid, not a stale saved layout.
      const payload = { ...prepared, TimeZone: timeZone, HeaderLanguage: request.headerLanguage };
      return GridQueryProvider.export(payload,request.signal);
    },
    getChooserMetadata:(gridId,signal)=>GridQueryProvider.chooserMetadata(Number(gridId),signal),
    loadPreferences:gridId=>{ assertCurrent(); return loadGridPreference(Number(gridId)); },
    savePreferences:async(gridId,preference)=>{
      assertCurrent();
      await saveGridPreference(Number(gridId),preference);
      assertCurrent();
      store.dispatch(gridByIdApi.util.invalidateTags([{type:'GridById',id:String(gridId)}]));
    },
    resetPreferences:async gridId=>{
      assertCurrent();
      await resetGridPreference(Number(gridId));
      assertCurrent();
      store.dispatch(gridByIdApi.util.invalidateTags([{type:'GridById',id:String(gridId)}]));
    },
  }),[store,timeZone,accountId,revision,scopeKey]);
  return <BsGridByIdProvider client={client}>{children}</BsGridByIdProvider>;
}
