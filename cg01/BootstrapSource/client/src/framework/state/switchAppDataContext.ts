import { appApi } from '../data/api/appApi';
import type { AppDataContext } from '../data/api/contracts';
import { replaceDataContext } from '../data/api/dataContextSlice';
import { initialAppNavigation } from '../navigation/appNavigation';
import { replaceGridViews } from './gridViewsSlice';
import { type AppStore } from './store';
import { resetWorkspaceNavigation } from './workspaceNavigationReducer';
/** Invoke only after the host dirty-navigation gate approves account/source changes. */
export function switchAppContext(store:AppStore,next:AppDataContext,initialRecordId:string|null=null):void{
  if(store.dispatch(appApi.util.getRunningMutationsThunk()).length)throw Error('Await pending Save before changing the data context.');
  for(const request of store.dispatch(appApi.util.getRunningQueriesThunk()))request.abort();
  store.dispatch(appApi.util.resetApiState());
  store.dispatch(replaceGridViews({}));
  store.dispatch(replaceDataContext(next));
  store.dispatch(resetWorkspaceNavigation(initialAppNavigation(initialRecordId)));
}
