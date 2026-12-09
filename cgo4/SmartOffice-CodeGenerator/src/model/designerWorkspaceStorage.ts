/** Keys are workspace-specific; standalone keeps the historical namespace. */
export function workspaceStorageKey(base: string, workspaceId = 'default'): string {
  return workspaceId === 'default' ? base : `${base}:workspace:${encodeURIComponent(workspaceId)}`;
}
export const draftScope = import.meta.env.VITE_DRAFT_SCOPE ?? 'default';
export const designerTabsKey=(workspaceId:string)=>workspaceStorageKey(`smartoffice-designer-tabs-v1:${draftScope}`,workspaceId);
export const legacyDocKey = draftScope === 'default' ? 'smartoffice-code-generator-doc-v1' : `smartoffice-code-generator-doc-v1:${draftScope}`;
export const legacyAttemptKey = `smartoffice-designer-save-attempt:${draftScope}`;
export function legacyWorkspaceData(workspaceId: string): { draft: boolean; receipt: boolean } {
  if (workspaceId === 'default') return { draft:false, receipt:false };
  try { return {draft: !!(localStorage.getItem(legacyDocKey) || localStorage.getItem(`${legacyDocKey}:recovery`)), receipt: !!localStorage.getItem(legacyAttemptKey)}; }
  catch { return {draft:false,receipt:true}; }
}

/** Explicit recovery/export; caller must confirm the originating workspace. */
export function exportWorkspaceRecovery(workspaceId:string,legacy=false):Record<string,string|null>{
 const doc=legacy?legacyDocKey:workspaceStorageKey(legacyDocKey,workspaceId);
 const receipt=legacy?legacyAttemptKey:workspaceStorageKey(legacyAttemptKey,workspaceId);
 const keys=[doc,`${doc}:recovery`,receipt,...(legacy?[]:[designerTabsKey(workspaceId)])];
 return Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]));
}
