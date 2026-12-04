import httpClient, { LONG_OPERATION_TIMEOUT } from '../util/httpClient';
import type { WorkspaceChangeSet, WorkspaceReceipt, WorkspaceResolution } from '../models/generation/Workspace';
import type { WorkspaceContext } from '../models/generation/Workspace';
import type { WorkspaceModelPreview } from '../models/generation/FreshModelPreview';

export async function previewFreshModels(workspace: WorkspaceContext, pageId: number, signal?: AbortSignal) {
  return (await httpClient.post<WorkspaceModelPreview>('/generation/fresh-models/preview', {
    workspaceId: workspace.workspaceId, workspaceRevision: workspace.revision, pageId,
  }, { signal, timeout: LONG_OPERATION_TIMEOUT })).data;
}

export async function applyFreshPreview(view: WorkspaceChangeSet, selectedChangeIds: string[], resolutions: WorkspaceResolution[], transactionId: string) {
  return (await httpClient.post<WorkspaceReceipt>('/generation/fresh-models/apply', {
    workspaceId: view.workspaceId, previewId: view.previewId, fingerprint: view.fingerprint, selectedChangeIds, resolutions, transactionId,
  }, { timeout: LONG_OPERATION_TIMEOUT })).data;
}
export async function resolveFreshPreview(view: WorkspaceChangeSet, resolution: WorkspaceResolution) {
  return (await httpClient.post<WorkspaceChangeSet>('/generation/fresh-models/resolve', {
    workspaceId: view.workspaceId, previewId: view.previewId, fingerprint: view.fingerprint, resolution,
  }, { timeout: LONG_OPERATION_TIMEOUT })).data;
}
