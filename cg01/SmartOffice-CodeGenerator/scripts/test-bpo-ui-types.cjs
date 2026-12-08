// Strict type-check of the new UI and real shared/API models with minimal external declarations.
// No npm package or browser build certification; those use the normal project build.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'cg-bpo-ui-types-'));
const write=(name,source)=>{const dest=path.join(root,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,source);};
const files=['src/components/ui/Menu.tsx','src/components/layout/TopBar.tsx','src/model/designerFileMenu.ts','src/components/changeManagement/ReviewCenter.tsx','src/components/layout/ReviewDockWorkspace.tsx','src/components/layout/DockPinButton.tsx','src/components/tools/SavedPagesPanel.tsx','src/components/tools/DesignSourceDialog.tsx','src/components/ui/ContextMenu.tsx','src/model/designExplorer.ts','src/models/designer/DesignerLayoutContract.ts','src/types/model.ts','src/types/ui.ts','src/model/sectionComponentIdentity.ts','src/model/sectionDependencies.ts','src/model/sectionContextBinding.ts','src/model/designerRootRules.ts','src/components/ui/TreeView.tsx','src/components/ui/Modal.tsx','src/components/ui/icons.tsx','src/workspace/WorkspaceBootstrapPage.tsx','src/workspace/WorkspaceShell.tsx','src/components/fileReview/FileExplorer.tsx','src/components/fileReview/FileReviewWorkspace.tsx','src/components/fileReview/SourceViewer.tsx','src/components/fileReview/FileComparer.tsx','src/model/freshModelPreview.ts','src/model/generationDiff.ts','src/models/generation/Bootstrap.ts','src/models/generation/Workspace.ts','src/models/generation/FreshModelPreview.ts','src/api/bootstrapApi.ts','src/lib/download.ts','src/lib/dnd.ts','src/components/changeManagement/WorkspaceSyncPanel.tsx','src/components/changeManagement/WorkspaceConflictReview.tsx','src/components/generation/FreshModelPreviewDialog.tsx','src/api/workspaceApi.ts','src/api/freshModelPreviewApi.ts','src/models/generation/ProjectGeneration.ts','src/models/generation/Generation.ts','src/model/freshWorkspaceApproval.ts','src/workspace/WorkspaceSession.tsx','src/workspace/WorkspaceConfigurationPage.tsx'];
try {
 for(const f of files)write(f,fs.readFileSync(f,'utf8'));
 for(const dir of ['src/model','src/models','src/types']) for(const f of fs.readdirSync(dir,{recursive:true})) {const full=path.join(dir,f);if(full.endsWith('.ts')&&fs.statSync(full).isFile())write(full,fs.readFileSync(full,'utf8'));}
 write('src/externals.d.ts',`declare module 'react' {
 export type RefObject<T>={readonly current:T|null};
 export interface ChangeEvent<T>{target:T;currentTarget:T;}
 export function useId():string;
 export type ReactNode=JSX.Element|string|number|boolean|null|undefined|ReactNode[];
 export type Dispatch<T>=(value:T|((prev:T)=>T))=>void;
 export function useState<T>(initial:T|(()=>T)):[T,Dispatch<T>];
 export function useRef<T>(initial:T):{current:T};
 export function useRef<T>(initial:T|null):{current:T|null};
 export type CSSProperties=Record<string,string|number|undefined>;
 export interface MouseEvent<T>{target:EventTarget;currentTarget:T;clientX:number;clientY:number;stopPropagation():void;preventDefault():void;}
 export interface PointerEvent<T> extends MouseEvent<T>{button:number;pointerId:number;clientX:number;}
 export interface DragEvent<T=Element> extends MouseEvent<T>{dataTransfer:DataTransfer;}
 export interface KeyboardEvent<T> extends MouseEvent<T>{key:string;shiftKey:boolean;}
 export function useLayoutEffect(fn:()=>void|(()=>void),deps:readonly unknown[]):void;
 export function useEffect(fn:()=>void|(()=>void),deps:readonly unknown[]):void;
 export interface Context<T> { Provider: (p:{value:T;children:ReactNode})=>JSX.Element }
 export function createContext<T>(initial:T):Context<T>;
 export function useContext<T>(context:Context<T>):T;
 export function useMemo<T>(fn:()=>T,deps:readonly unknown[]):T;
 }
 declare module 'react/jsx-runtime' {export function jsx(type:unknown,props:unknown):JSX.Element;export const jsxs:typeof jsx;export const Fragment:unknown;}
 declare module '*.css' {}
 declare module '*.svg' {const url:string;export default url;}
 declare namespace JSX {interface Element { readonly __jsx?: unique symbol; } interface ElementChildrenAttribute {children:{}} interface IntrinsicAttributes {key?:string|number} interface IntrinsicElements { [element:string]: { [attr:string]:unknown; onChange?:(e:{target:HTMLInputElement;currentTarget:HTMLInputElement})=>void; onClick?:(e:import('react').MouseEvent<HTMLButtonElement>)=>void; onBlur?:(e:{relatedTarget:EventTarget|null})=>void; onKeyDown?:(e:import('react').KeyboardEvent<HTMLDivElement>)=>void; onContextMenu?:(e:import('react').MouseEvent<HTMLElement>)=>void; onDoubleClick?:(e:import('react').MouseEvent<HTMLElement>)=>void; onMouseDown?:(e:import('react').MouseEvent<HTMLElement>)=>void; onPointerDown?:(e:import('react').PointerEvent<HTMLElement>)=>void; onPointerMove?:(e:import('react').PointerEvent<HTMLElement>)=>void; children?:import('react').ReactNode; }; }}
 `);
 write('src/util/httpClient.ts',`export function getApiFailure(e:unknown){return {message:String(e),fields:{}}} const httpClient={ async get<T>(url:string,config?:unknown):Promise<{data:T}>{throw Error(url)},async post<T>(url:string,body:unknown,config?:unknown):Promise<{data:T}>{throw Error(url)}};export default httpClient;`);
 write('src/api/designerApi.ts',`import type {DesignerPage} from '../models/designer/DesignerDocument';export const designerApi={async pages():Promise<DesignerPage[]>{return []},async sourceFiles(w:string,p:number,s?:AbortSignal):Promise<import('../models/designer/DesignerDocument').DesignerSourceFile[]>{return []},async sourceFile(w:string,p:number,r:string,s?:AbortSignal):Promise<import('../models/designer/DesignerDocument').DesignerSourceContent>{throw Error(r)}};`);
 write('src/models/designer/DesignerDocument.ts',fs.readFileSync('src/models/designer/DesignerDocument.ts','utf8'));
 write('src/workspace/NavigationGuard.tsx',`export function useNavigationGuard(){return {proceed:(action:()=>void)=>action()}}`);

 write('src/workspace/LegacyWorkspaceBootstrapPage.tsx',`export default function LegacyWorkspaceBootstrapPage(){return null}`);
 execFileSync('tsc',['--noEmit','--strict','--target','ES2020','--lib','ES2020,DOM,DOM.Iterable','--module','ESNext','--moduleResolution','bundler','--jsx','react-jsx','--skipLibCheck',path.join(root,'src/externals.d.ts'),...files.map(f=>path.join(root,f))],{stdio:'inherit'});
 console.log('PASS strict targeted UI prop/state/API-model typecheck with external React/host declaration doubles; not a real React/Vite dependency build.');
}finally{fs.rmSync(root,{recursive:true,force:true});}
