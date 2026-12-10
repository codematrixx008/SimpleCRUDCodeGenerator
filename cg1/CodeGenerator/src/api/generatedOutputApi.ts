import httpClient from '../util/httpClient';
import type { GeneratedFileContent, GeneratedFileNode, GenerationRunInfo } from '../models/generation/GeneratedOutput';
export async function latestOutput(pageId: number, signal?: AbortSignal): Promise<GenerationRunInfo | null> {
  return (await httpClient.get<{run: GenerationRunInfo | null}>('/generation/output/latest', { params: { pageId }, signal })).data.run;
}
export async function outputTree(runId: string, signal?: AbortSignal): Promise<GeneratedFileNode[]> {
  return (await httpClient.get<GeneratedFileNode[]>(`/generation/output/${encodeURIComponent(runId)}/tree`, {signal})).data;
}
export async function outputFile(runId: string, path: string, signal?: AbortSignal): Promise<GeneratedFileContent> {
  return (await httpClient.get<GeneratedFileContent>(`/generation/output/${encodeURIComponent(runId)}/file`, {params: {path}, signal})).data;
}
