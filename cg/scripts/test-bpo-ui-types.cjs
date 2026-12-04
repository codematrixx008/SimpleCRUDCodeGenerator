// Strict type-check of the new UI and real shared/API models with minimal external declarations.
// No npm package or browser build certification; those use the normal project build.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'cg-bpo-ui-types-'));
const write=(name,source)=>{const dest=path.join(root,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,source);};
const files=['src/workspace/WorkspaceBootstrapPage.tsx','src/workspace/WorkspaceShell.tsx','src/components/fileReview/FileExplorer.tsx','src/components/fileReview/FileReviewWorkspace.tsx','src/components/fileReview/SourceViewer.tsx','src/components/fileReview/FileComparer.tsx','src/model/freshModelPreview.ts','src/model/generationDiff.ts','src/models/generation/Bootstrap.ts','src/models/generation/Workspace.ts','src/models/generation/FreshModelPreview.ts','src/api/bootstrapApi.ts','src/lib/download.ts','src/components/generation/WorkspaceSyncPanel.tsx','src/components/generation/WorkspaceConflictReview.tsx','src/components/generation/FreshModelPreviewDialog.tsx','src/api/workspaceApi.ts','src/api/freshModelPreviewApi.ts','src/models/generation/ProjectGeneration.ts','src/models/generation/Generation.ts','src/model/freshWorkspaceApproval.ts','src/workspace/WorkspaceSession.tsx','src/workspace/WorkspaceConfigurationPage.tsx'];
try {
 for(const f of files)write(f,fs.readFileSync(f,'utf8'));
 write('src/externals.d.ts',`declare module 'react' {
 export type ReactNode=JSX.Element|string|number|boolean|null|undefined|ReactNode[];
 export type Dispatch<T>=(value:T|((prev:T)=>T))=>void;
 export function useState<T>(initial:T|(()=>T)):[T,Dispatch<T>];
 export function useRef<T>(initial:T):{current:T};
 export function useEffect(fn:()=>void|(()=>void),deps:readonly unknown[]):void;
 export interface Context<T> { Provider: (p:{value:T;children:ReactNode})=>JSX.Element }
 export function createContext<T>(initial:T):Context<T>;
 export function useContext<T>(context:Context<T>):T;
 export function useMemo<T>(fn:()=>T,deps:readonly unknown[]):T;
 }
 declare module 'react/jsx-runtime' {export function jsx(type:unknown,props:unknown):JSX.Element;export const jsxs:typeof jsx;export const Fragment:unknown;}
 declare module '*.css' {}
 declare namespace JSX {interface Element { readonly __jsx?: unique symbol; } interface ElementChildrenAttribute {children:{}} interface IntrinsicAttributes {key?:string|number} interface IntrinsicElements { [element:string]: { [attr:string]:unknown; onChange?:(e:{target:{value:string;checked:boolean}})=>void; children?:import('react').ReactNode; }; }}
 `);
 write('src/util/httpClient.ts',`export function getApiFailure(e:unknown){return {message:String(e),fields:{}}} const httpClient={ async get<T>(url:string,config?:unknown):Promise<{data:T}>{throw Error(url)},async post<T>(url:string,body:unknown,config?:unknown):Promise<{data:T}>{throw Error(url)}};export default httpClient;`);
 write('src/api/designerApi.ts',`import type {DesignerPage} from '../models/designer/DesignerDocument';export const designerApi={async pages():Promise<DesignerPage[]>{return []}};`);
 write('src/models/designer/DesignerDocument.ts',`export interface DesignerPage {PageID:number; PageName:string; PageTitle:string; IsActive:boolean;PrimaryTableID:number|null}`);
 write('src/workspace/NavigationGuard.tsx',`export function useNavigationGuard(){return {proceed:(action:()=>void)=>action()}}`);

 write('src/workspace/LegacyWorkspaceBootstrapPage.tsx',`export default function LegacyWorkspaceBootstrapPage(){return null}`);
 write('src/components/ui/Modal.tsx',`import type {ReactNode} from 'react';export default function Modal(p:{labelId:string;wide?:boolean;onClose:()=>void;children:ReactNode}){return null}`);
 write('src/components/ui/icons.tsx',`export type IconName='listLayout'|'columns'|'layout'|'moon'|'sun';export function Icon(p:{name:IconName}){return null}export function Logo(){return null}`);
 execFileSync('tsc',['--noEmit','--strict','--target','ES2020','--module','ESNext','--moduleResolution','bundler','--jsx','react-jsx','--skipLibCheck',path.join(root,'src/externals.d.ts'),...files.map(f=>path.join(root,f))],{stdio:'inherit'});
 console.log('PASS strict targeted UI prop/state/API-model typecheck with external React/host declaration doubles; not a real React/Vite dependency build.');
}finally{fs.rmSync(root,{recursive:true,force:true});}
