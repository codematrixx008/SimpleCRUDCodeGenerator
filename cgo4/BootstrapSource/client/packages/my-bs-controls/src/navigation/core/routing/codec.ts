import type { BsTabId } from '../../registry';
import type { BsUrlRegistry, BsUrlParent, BsUrlLeaf, BsUrlLocation, BsUrlParseResult } from './types';

class RouteFailure extends Error {
  constructor(readonly status:400|403|404,readonly code:string,message:string){super(message);}
}
const fail=(status:400|403|404,code:string,message:string):never=>{throw new RouteFailure(status,code,message);};
const safeKey=(value:string)=>/^[a-z][a-z0-9-]*$/.test(value);
const idValid=(id:string,registry:BsUrlRegistry)=>!!id&&id.length<=(registry.maxIdLength??200)&&id.trim()===id&&!/[\u0000-\u001f\u007f\\/]/.test(id);
const names=(item:{id:BsTabId;aliases?:readonly string[]})=>[String(item.id),...(item.aliases??[])];
const same=(a:BsTabId,b:BsTabId)=>a===b;
function lookup<T extends {id:BsTabId;aliases?:readonly string[]}>(items:readonly T[],key:string):T|undefined{return items.find(item=>names(item).includes(key));}
export function validateBsUrlRegistry(registry:BsUrlRegistry):void {
  const unique=(values:readonly string[],what:string)=>{if(new Set(values).size!==values.length)throw Error(`Duplicate ${what} route key`);};
  unique(registry.workspaces.map(item=>item.key),'workspace');unique(registry.contextKeys,'context');
  if(registry.contextKeys.some(key=>!safeKey(key))||registry.workspaces.some(item=>!safeKey(item.key)))throw Error('Invalid workspace/context key');
  unique(registry.parents.flatMap(names),'parent');
  for(const parent of registry.parents){
    unique(parent.children.flatMap(names),'child');
    if(!parent.children.some(child=>same(child.id,parent.defaultChildId)))throw Error('Invalid route default child');
    if(parent.contextKey&&!registry.contextKeys.includes(parent.contextKey))throw Error('Unknown parent context key');
  }
  for(const workspace of registry.workspaces){
    if(workspace.defaultParentId!==undefined&&!registry.parents.some(parent=>same(parent.id,workspace.defaultParentId!)))throw Error('Invalid workspace default parent');
    if(workspace.allowedParentIds){
      unique(workspace.allowedParentIds.map(String),'workspace parent');
      if(workspace.allowedParentIds.some(id=>!registry.parents.some(parent=>same(parent.id,id))))throw Error('Invalid workspace parent');
      if(workspace.defaultParentId!==undefined&&!workspace.allowedParentIds.includes(workspace.defaultParentId))throw Error('Workspace default parent is outside membership');
    }
  }
}
function tab(registry:BsUrlRegistry,parentId:BsTabId,childId:BsTabId):{parent:BsUrlParent;leaf:BsUrlLeaf}{
  const parent=registry.parents.find(item=>same(item.id,parentId));
  const leaf=parent?.children.find(item=>same(item.id,childId));
  if(!parent||!leaf)return fail(404,'unknown-tab','The requested tab is not registered.');
  if(parent.visible===false||parent.disabled||leaf.visible===false||leaf.disabled)return fail(403,'tab-forbidden','This tab is not available.');
  return {parent,leaf};
}
function normalized(location:BsUrlLocation,registry:BsUrlRegistry):BsUrlLocation{
  const workspace=registry.workspaces.find(item=>item.key===location.workspace);
  if(!workspace)return fail(404,'unknown-workspace','The requested workspace is not registered.');
  const contextIds:Record<string,string>={};
  if(Object.keys(location.contextIds).length>8)return fail(400,'context-limit','Too many context IDs.');
  for(const[key,value]of Object.entries(location.contextIds)){
    if(!registry.contextKeys.includes(key))return fail(400,'unknown-context','The requested context is not registered.');
    if(!idValid(value,registry))return fail(400,'invalid-id','Invalid context record ID.');
    contextIds[key]=value;
  }
  if(location.kind==='workspace'){
    if(workspace.defaultParentId!==undefined){
      const parent=registry.parents.find(parent=>same(parent.id,workspace.defaultParentId!))!;
      return normalized({kind:'tab',workspace:location.workspace,parentId:parent.id,childId:parent.defaultChildId,recordId:null,contextIds},registry);
    }
    return {...location,contextIds};
  }
  if(workspace.defaultParentId===undefined)return fail(400,'workspace-has-no-tabs','This workspace has no tab routes.');
  if(workspace.allowedParentIds&&!workspace.allowedParentIds.includes(location.parentId))return fail(404,'parent-outside-workspace','The requested parent tab does not belong to this workspace.');
  const {parent,leaf}=tab(registry,location.parentId,location.childId);
  if(leaf.requiresRecord&&location.recordId===null)return fail(400,'record-required','Select a record from List to open this page.');
  if(location.recordId!==null){
    if(!idValid(location.recordId,registry))return fail(400,'invalid-id','Invalid active record ID.');
    if(leaf.acceptsRecord===false)return fail(400,'record-not-supported','This List route does not have an active detail record.');
    if(parent.contextKey&&contextIds[parent.contextKey]!==undefined){
      if(contextIds[parent.contextKey]!==location.recordId)return fail(400,'context-mismatch','The path and context refer to different records.');
      delete contextIds[parent.contextKey];
    }
  }
  return {...location,contextIds};
}
export function buildBsUrl(location:BsUrlLocation,registry:BsUrlRegistry):string{
  validateBsUrlRegistry(registry);const route=normalized(location,registry);
  const parts=['','app',encodeURIComponent(route.workspace)];
  if(route.kind==='tab'){
    parts.push('t',encodeURIComponent(String(route.parentId)),encodeURIComponent(String(route.childId)));
    if(route.recordId!==null)parts.push('r',encodeURIComponent(route.recordId));
  }
  const params=new URLSearchParams();
  for(const key of Object.keys(route.contextIds).sort())params.set('ctx.'+key,route.contextIds[key]);
  const result=parts.join('/')+(params.size?'?'+params.toString():'');
  if(result.length>(registry.maxUrlLength??4096))return fail(400,'url-limit','The URL is too long.');
  return result;
}
/** A pure codec: registered aliases normalize to IDs; it owns no history/store. */
export function parseBsUrl(pathname:string,search:string,registry:BsUrlRegistry):BsUrlParseResult{
  try{
    validateBsUrlRegistry(registry);
    if(pathname.length+search.length>(registry.maxUrlLength??4096))return fail(400,'url-limit','The URL is too long.');
    if(/%(?![0-9a-f]{2})/i.test(pathname+search))return fail(400,'invalid-encoding','Malformed URL encoding.');
    decodeURIComponent(search.replaceAll('+',' '));
    const path=pathname.length>1?pathname.replace(/\/$/,''):pathname;
    const parts=path.split('/').slice(1).map(part=>decodeURIComponent(part));
    if(parts[0]!=='app'||![2,4,5,7].includes(parts.length))return fail(404,'unknown-route','The requested page does not exist.');
    const contextIds:Record<string,string>={};
    for(const[key,value]of new URLSearchParams(search)){
      if(!key.startsWith('ctx.')||!registry.contextKeys.includes(key.slice(4)))return fail(400,'unknown-query','This URL contains an unsupported parameter.');
      const name=key.slice(4);if(Object.hasOwn(contextIds,name))return fail(400,'duplicate-context','Duplicate context IDs are ambiguous.');
      contextIds[name]=value;
    }
    let route:BsUrlLocation={kind:'workspace',workspace:parts[1],contextIds};
    if(parts.length>2){
      if(parts[2]!=='t'||(parts.length===7&&parts[5]!=='r'))return fail(404,'unknown-route','The requested page does not exist.');
      const parent=lookup(registry.parents,parts[3]);if(!parent)return fail(404,'unknown-parent','The requested parent tab does not exist.');
      const leaf=parts.length===4?parent.children.find(child=>same(child.id,parent.defaultChildId)):lookup(parent.children,parts[4]);
      if(!leaf)return fail(404,'unknown-child','The requested child tab does not exist in this parent.');
      route={kind:'tab',workspace:parts[1],parentId:parent.id,childId:leaf.id,recordId:parts.length===7?parts[6]:null,contextIds};
    }
    route=normalized(route,registry);
    return {ok:true,location:route,canonicalUrl:buildBsUrl(route,registry)};
  }catch(error){
    return {ok:false,error:error instanceof RouteFailure?{status:error.status,code:error.code,message:error.message}:{status:400,code:'invalid-url',message:error instanceof URIError?'Malformed URL encoding.':String(error)}};
  }
}
