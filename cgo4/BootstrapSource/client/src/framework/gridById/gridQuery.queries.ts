import { appApi } from '../data/api/appApi';
import { getAccountUserId } from '../userContext/accountSession';
import { GridQueryProvider } from './gridQuery.provider';
import type { GridQueryRequest, GridQueryResponse } from '../../../packages/grid-query-core/src/index.mjs';
/** GridId cache is scoped to the current demo user. Business CRUD uses the same SQL API. */
export const gridByIdApi = appApi.injectEndpoints({ endpoints: builder => ({
  getNumericGridPage: builder.query<GridQueryResponse, {scopeKey:string;userId:number;request:GridQueryRequest;rowIdColumnId?:number}>({
    async queryFn(args, api) {
      try {
        if (args.userId !== getAccountUserId()) throw Error('Stale user GridId request');
        return { data: await GridQueryProvider.query(args.request, api.signal, args.rowIdColumnId) };
      } catch (error) {
        return { error: { status: 'CUSTOM_ERROR' as const, error: error instanceof Error ? error.message : String(error) } };
      }
    },
    providesTags: (_result, _error, arg) => [{type:'GridById' as const,id:String(arg.request.GridId)}],
  }),
}), overrideExisting:false });
