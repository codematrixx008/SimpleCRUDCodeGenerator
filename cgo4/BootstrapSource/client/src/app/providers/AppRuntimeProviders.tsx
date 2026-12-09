import { resolveFormControlDefaults } from '../../framework/state/formPreferences';
import { AppOptionActions } from './AppOptionActions';
import { OpenRecordsProvider } from '../../framework/navigation/OpenRecordsProvider';
import { ApiConnectivityProvider } from '../connectivity/ApiConnectivityProvider';
import {AppPreviewHost} from '../preview/AppPreviewHost';
import { type ReactNode } from 'react';
import { BsControlProvider, BsModuleSearchProvider } from 'my-bs-controls';
import { useApplicationRuntime } from '../../framework/runtime/useApplicationRuntime';
import { FrameworkRuntimeProvider } from '../../framework/runtime/FrameworkRuntimeProvider';
import { AppServicesProvider } from '../../framework/runtime/FrameworkServicesProvider';
import { WorkspaceProvider } from '../../framework/pageFramework/WorkspaceProvider';
import { useWorkspace } from '../../framework/pageFramework/hooks/useWorkspace';
import { createCollectionCommands } from '../../framework/entityRuntime/collections/actions/createCollectionCommands';
import { AppGridByIdProvider } from '../../framework/gridById/AppGridByIdProvider';
import type { WorkspacePorts } from '../../framework/pageFramework/hooks/useWorkspace';
/** App-level host only: no business module-specific hooks/providers. */
function Composition({children}:{children:ReactNode}) {
 const core=useApplicationRuntime({initialLocalRecordId:()=>null,closeFeatureTransient:()=>{}});
 const collections=createCollectionCommands({
   store:core.store,getStore:core.dataAccess.getState,setStore:core.setStore,setEditor:core.setEditor,
   directoryGridRef:core.directoryGridRef,notify:core.notify,
   commitEditorStore: async update=>{core.setStore(update);return true;},
   canRunCommand:()=>!core.urlNavigation.isPending() && core.capabilities.writable,
 });
 const ports:WorkspacePorts={actions:[],root:{add:()=>{},edit:()=>{},delete:()=>{}},collections};
 const workspace=useWorkspace(core,ports);
 return <BsControlProvider defaults={resolveFormControlDefaults(core.formPreferences)}>
  <FrameworkRuntimeProvider value={core}><WorkspaceProvider value={workspace}>
   <OpenRecordsProvider><AppServicesProvider value={workspace.appServices}><AppGridByIdProvider><AppPreviewHost><ApiConnectivityProvider><AppOptionActions>{children}</AppOptionActions></ApiConnectivityProvider></AppPreviewHost></AppGridByIdProvider></AppServicesProvider></OpenRecordsProvider>
  </WorkspaceProvider></FrameworkRuntimeProvider></BsControlProvider>;
}
export function AppRuntimeProviders({children}:{children:ReactNode}){
 return <BsModuleSearchProvider><Composition>{children}</Composition></BsModuleSearchProvider>;
}
