import type {
  ProjectGenerationRequest,
  RegistryScan,
} from '../models/generation/ProjectGeneration';
import type {
  DepartmentWorkspaceReview,
  WorkspaceChangeSet,
  WorkspaceHistory,
  WorkspaceReceipt,
  WorkspaceResolution,
  WorkspaceRollbackPreview,
} from '../models/generation/Workspace';
import httpClient, { LONG_OPERATION_TIMEOUT } from '../util/httpClient';
import type {
  LocalWorkspaceRequest,
  LocalWorkspaceStatus,
  WorkspaceContext,
  WorkspaceRegistration,
  WorkspaceValidation,
} from '../models/generation/Workspace';

export const workspaceApi = {
  async reviewDepartment(workspace: WorkspaceContext, request: { pageId: number; childTabId: number; expectedRevision: string; expectedFingerprint: string }, signal?: AbortSignal): Promise<DepartmentWorkspaceReview> {
    return (await httpClient.post<DepartmentWorkspaceReview>('/generation/workspace/dec01-department-review', {
      workspaceId: workspace.workspaceId, workspaceRevision: workspace.revision, ...request,
    }, { signal, timeout: LONG_OPERATION_TIMEOUT })).data;
  },
  async applyDepartment(workspace: WorkspaceContext, request: { pageId: number; childTabId: number; expectedRevision: string; expectedFingerprint: string }, review: DepartmentWorkspaceReview, selectedPaths: string[], transactionId: string): Promise<WorkspaceReceipt> {
    return (await httpClient.post<WorkspaceReceipt>('/generation/workspace/dec01-department-apply', {
      review: { workspaceId: workspace.workspaceId, workspaceRevision: workspace.revision, ...request },
      expectedWorkspaceFingerprint: review.workspaceFingerprint, selectedPaths, transactionId,
    }, { timeout: LONG_OPERATION_TIMEOUT })).data;
  },
  async localStatus(): Promise<LocalWorkspaceStatus> {
    return (await httpClient.get<LocalWorkspaceStatus>('/workspaces/local-setup')).data;
  },
  async validateLocal(request: LocalWorkspaceRequest): Promise<WorkspaceValidation> {
    return (await httpClient.post<WorkspaceValidation>('/workspaces/local-setup/validate', request)).data;
  },
  async saveLocal(request: LocalWorkspaceRequest): Promise<WorkspaceContext> {
    return (await httpClient.post<WorkspaceContext>('/workspaces/local-setup', request)).data;
  },
  async selectLocal(workspaceId: string): Promise<WorkspaceContext> {
    return (await httpClient.post<WorkspaceContext>('/workspaces/local-setup/select', { workspaceId })).data;
  },
  async download(preview: WorkspaceChangeSet, signal?: AbortSignal): Promise<Blob> {
    return (
      await httpClient.post<Blob>(
        '/generation/workspace/download',
        {
          workspaceId: preview.workspaceId,
          previewId: preview.previewId,
          fingerprint: preview.fingerprint,
        },
        { signal, responseType: 'blob', timeout: LONG_OPERATION_TIMEOUT },
      )
    ).data;
  },
  async validate(request: WorkspaceRegistration): Promise<WorkspaceValidation> {
    return (await httpClient.post<WorkspaceValidation>('/workspaces/validate', request)).data;
  },
  async register(request: WorkspaceRegistration): Promise<WorkspaceContext> {
    return (await httpClient.post<WorkspaceContext>('/workspaces', request)).data;
  },
  async get(id: string): Promise<WorkspaceContext> {
    return (await httpClient.get<WorkspaceContext>(`/workspaces/${id}`)).data;
  },
  async list(): Promise<WorkspaceContext[]> {
    return (await httpClient.get<WorkspaceContext[]>('/workspaces')).data;
  },
  async preview(
    workspace: WorkspaceContext,
    generation: ProjectGenerationRequest,
    signal?: AbortSignal,
  ): Promise<WorkspaceChangeSet> {
    return (
      await httpClient.post<WorkspaceChangeSet>(
        '/generation/workspace/preview',
        {
          workspaceId: workspace.workspaceId,
          workspaceRevision: workspace.revision,
          generation,
        },
        { signal, timeout: LONG_OPERATION_TIMEOUT },
      )
    ).data;
  },
  async resolve(
    preview: WorkspaceChangeSet,
    resolution: WorkspaceResolution,
    signal?: AbortSignal,
  ): Promise<WorkspaceChangeSet> {
    return (
      await httpClient.post<WorkspaceChangeSet>('/generation/workspace/resolve', {
        workspaceId: preview.workspaceId,
        previewId: preview.previewId,
        fingerprint: preview.fingerprint,
        resolution,
      }, { signal, timeout: LONG_OPERATION_TIMEOUT })
    ).data;
  },
  async apply(
    preview: WorkspaceChangeSet,
    selectedChangeIds: string[],
    resolutions: WorkspaceResolution[],
    transactionId: string,
    signal?: AbortSignal,
  ): Promise<WorkspaceReceipt> {
    return (
      await httpClient.post<WorkspaceReceipt>(
        '/generation/workspace/apply',
        {
          workspaceId: preview.workspaceId,
          previewId: preview.previewId,
          fingerprint: preview.fingerprint,
          selectedChangeIds,
          resolutions,
          transactionId,
        },
        { signal, timeout: LONG_OPERATION_TIMEOUT },
      )
    ).data;
  },
  async scan(workspace: WorkspaceContext, signal?: AbortSignal): Promise<RegistryScan> {
    return (
      await httpClient.post<RegistryScan>(
        `/workspaces/${workspace.workspaceId}/registry/scan`,
        {},
        { signal, timeout: 60000 },
      )
    ).data;
  },
  async applyRegistry(
    workspace: WorkspaceContext,
    expectedFingerprint: string,
    artifactIds: string[],
  ): Promise<WorkspaceContext> {
    return (
      await httpClient.post<WorkspaceContext>(
        `/workspaces/${workspace.workspaceId}/registry/apply`,
        {
          expectedRevision: workspace.revision,
          expectedFingerprint,
          artifactIds,
        },
      )
    ).data;
  },
  async history(id: string, signal?: AbortSignal): Promise<WorkspaceHistory[]> {
    return (await httpClient.get<WorkspaceHistory[]>(`/workspaces/${id}/history`, { signal })).data;
  },
  async recover(id: string, signal?: AbortSignal): Promise<WorkspaceContext> {
    return (
      await httpClient.post<WorkspaceContext>(`/workspaces/${id}/recover`, {}, { signal, timeout: LONG_OPERATION_TIMEOUT })
    ).data;
  },
  async rollbackPreview(id: string, transactionId: string, signal?: AbortSignal): Promise<WorkspaceRollbackPreview> {
    return (
      await httpClient.post<WorkspaceRollbackPreview>(`/workspaces/${id}/rollback/preview`, {
        transactionId,
      }, { signal })
    ).data;
  },
  async rollback(
    id: string,
    preview: WorkspaceRollbackPreview,
    rollbackId: string,
    selectedPaths?: string[],
    signal?: AbortSignal,
  ): Promise<WorkspaceReceipt> {
    return (
      await httpClient.post<WorkspaceReceipt>(
        `/workspaces/${id}/rollback/apply`,
        {
          transactionId: preview.transactionId,
          fingerprint: preview.fingerprint,
          rollbackId,
          selectedPaths,
        },
        { signal, timeout: LONG_OPERATION_TIMEOUT },
      )
    ).data;
  },
};
