import httpClient from '../util/httpClient';
import type { GenerationRequest, GenerationResult, ProjectScopeSummary } from '../models/generation/GenerationResult';
export async function generateModule(request: GenerationRequest): Promise<GenerationResult> {
  return (await httpClient.post<GenerationResult>('/generation/generate', request, { timeout: 120000 })).data;
}

export async function readProjectScope(signal?: AbortSignal): Promise<ProjectScopeSummary> {
  return (await httpClient.get<ProjectScopeSummary>('/generation/project-scope', {signal, timeout: 120000})).data;
}
export async function generateProject(expectedRevision: string): Promise<GenerationResult> {
  return (await httpClient.post<GenerationResult>('/generation/generate-project', {expectedRevision}, {timeout: 120000})).data;
}
