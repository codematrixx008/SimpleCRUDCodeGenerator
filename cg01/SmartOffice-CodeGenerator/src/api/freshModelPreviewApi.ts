import httpClient from '../util/httpClient';
import type { WorkspaceChangeSet, WorkspaceReceipt, WorkspaceResolution } from '../models/generation/Workspace';
import type { WorkspaceContext } from '../models/generation/Workspace';
import type { WorkspaceModelPreview, GenerationOnlyIntent, GenerationOnlyPlan } from '../models/generation/FreshModelPreview';

export async function previewFreshModels(workspace: WorkspaceContext, pageId: number, signal?: AbortSignal) {
  return (await httpClient.post<WorkspaceModelPreview>('/generation/fresh-models/preview', {
    workspaceId: workspace.workspaceId, workspaceRevision: workspace.revision, pageId,
  }, { signal, timeout: 120000 })).data;
}

export async function previewProjectChanges(workspace: WorkspaceContext, signal?: AbortSignal) {
  return (await httpClient.post<WorkspaceModelPreview>('/generation/fresh-models/preview', {
    workspaceId: workspace.workspaceId, workspaceRevision: workspace.revision, scope: 'Project',
  }, { signal, timeout: 120000 })).data;
}

export async function inspectGenerationOnlyScope(workspace: WorkspaceContext, outputIntent: GenerationOnlyIntent, signal?: AbortSignal) {
  return (await httpClient.post<GenerationOnlyPlan>('/generation/fresh-models/output-scope', {
    workspaceId: workspace.workspaceId, workspaceRevision: workspace.revision, scope: 'Project', outputIntent,
  }, { signal, timeout: 120000 })).data;
}

export async function applyFreshPreview(view: WorkspaceChangeSet, selectedChangeIds: string[], resolutions: WorkspaceResolution[], transactionId: string) {
  return (await httpClient.post<WorkspaceReceipt>('/generation/fresh-models/apply', {
    workspaceId: view.workspaceId, previewId: view.previewId, fingerprint: view.fingerprint, selectedChangeIds, resolutions, transactionId,
  }, { timeout: 120000 })).data;
}
export async function resolveFreshPreview(view: WorkspaceChangeSet, resolution: WorkspaceResolution) {
  return (await httpClient.post<WorkspaceChangeSet>('/generation/fresh-models/resolve', {
    workspaceId: view.workspaceId, previewId: view.previewId, fingerprint: view.fingerprint, resolution,
  }, { timeout: 120000 })).data;
}

export async function previewGenerationOnly(workspace: WorkspaceContext, outputIntent: GenerationOnlyIntent, signal?: AbortSignal) {
  return (await httpClient.post<WorkspaceModelPreview>('/generation/fresh-models/output-preview', {
    workspaceId: workspace.workspaceId, workspaceRevision: workspace.revision, scope: 'Project', outputIntent,
  }, { signal, timeout: 120000 })).data;
}

export async function publishGenerationOnly(view: WorkspaceChangeSet, selectedChangeIds: string[], resolutions: WorkspaceResolution[], transactionId: string) {
  return (await httpClient.post<WorkspaceReceipt>('/generation/fresh-models/output-publish', {
    workspaceId: view.workspaceId, previewId: view.previewId, fingerprint: view.fingerprint, selectedChangeIds, resolutions, transactionId,
  }, { timeout: 120000 })).data;
}
export async function downloadGenerationOnly(view: WorkspaceChangeSet, changeId?: string, selectedChangeIds?: string[]) {
  return (await httpClient.post<Blob>('/generation/fresh-models/output-download', {
    workspaceId:view.workspaceId, previewId:view.previewId, fingerprint:view.fingerprint, changeId, selectedChangeIds,
  }, { responseType:'blob', timeout:120000 })).data;
}

export async function resolveGenerationOnly(view: WorkspaceChangeSet, resolution: WorkspaceResolution) {
  return (await httpClient.post<WorkspaceChangeSet>('/generation/fresh-models/output-resolve', {
    workspaceId:view.workspaceId,previewId:view.previewId,fingerprint:view.fingerprint,resolution,
  }, {timeout:120000})).data;
}
export async function generationOnlyAction(workspace: WorkspaceContext, action: 'Capabilities'|'OpenFolder'|'OpenVSCode'|'OpenContainingFolder'|'FilePath', view?: WorkspaceChangeSet, changeId?:string) {
  return (await httpClient.post<{openFolder?:boolean;openContainingFolder?:boolean;openVsCode?:boolean;localHost?:boolean;launched?:boolean;fullPath?:string}>('/generation/fresh-models/output-action', {workspaceId:workspace.workspaceId,workspaceRevision:workspace.revision,action,previewId:view?.previewId,fingerprint:view?.fingerprint,changeId})).data;
}
