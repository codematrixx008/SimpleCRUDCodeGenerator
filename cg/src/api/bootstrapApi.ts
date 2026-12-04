import type { BootstrapFile, BootstrapFileContent, BootstrapPlan, BootstrapStatus } from '../models/generation/Bootstrap';
import httpClient from '../util/httpClient';

const base = (id: string) => `/workspaces/${encodeURIComponent(id)}/bootstrap`;
const planPath = (plan: BootstrapPlan) => `${base(plan.workspaceId)}/plans/${encodeURIComponent(plan.planId)}`;
const operationPath = (id: string, operationId: string) => `${base(id)}/operations/${encodeURIComponent(operationId)}`;

export const bootstrapApi = {
  async prepare(id: string, signal?: AbortSignal): Promise<BootstrapPlan> {
    return (await httpClient.post<BootstrapPlan>(`${base(id)}/prepare`, {}, { signal, timeout: 120000 })).data;
  },
  async files(plan: BootstrapPlan, signal?: AbortSignal): Promise<BootstrapFile[]> {
    return (await httpClient.get<BootstrapFile[]>(`${planPath(plan)}/files`, { signal })).data;
  },
  async content(plan: BootstrapPlan, fileId: number, signal?: AbortSignal): Promise<BootstrapFileContent> {
    return (await httpClient.get<BootstrapFileContent>(`${planPath(plan)}/files/${fileId}`, { signal })).data;
  },
  async downloadFile(plan: BootstrapPlan, fileId: number): Promise<Blob> {
    return (await httpClient.get<Blob>(`${planPath(plan)}/files/${fileId}/download`, { responseType: 'blob' })).data;
  },
  async download(plan: BootstrapPlan): Promise<Blob> {
    return (await httpClient.get<Blob>(`${planPath(plan)}/download`, { responseType: 'blob', timeout: 120000 })).data;
  },
  async start(plan: BootstrapPlan, operationId: string): Promise<BootstrapStatus> {
    return (await httpClient.post<BootstrapStatus>(`${base(plan.workspaceId)}/start`, {
      planId: plan.planId, fingerprint: plan.fingerprint, expectedWorkspaceRevision: plan.workspaceRevision, operationId,
    }, { timeout: 120000 })).data;
  },
  async active(id: string, signal?: AbortSignal): Promise<BootstrapStatus | null> {
    return (await httpClient.get<{ operation: BootstrapStatus | null }>(`${base(id)}/active`, { signal })).data.operation;
  },
  async status(id: string, operationId: string, signal?: AbortSignal): Promise<BootstrapStatus> {
    return (await httpClient.get<BootstrapStatus>(operationPath(id, operationId), { signal })).data;
  },
  async cancel(id: string, operationId: string): Promise<BootstrapStatus> {
    return (await httpClient.post<BootstrapStatus>(`${operationPath(id, operationId)}/cancel`, {})).data;
  },
  async recover(id: string): Promise<BootstrapStatus> {
    return (await httpClient.post<BootstrapStatus>(`${base(id)}/recover`, {}, { timeout: 120000 })).data;
  },
};
