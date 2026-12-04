import type {
  ModuleContractPreview,
  ModuleGenerationSelection,
  ProjectGenerationRequest,
  ProjectGenerationResult,
  ProjectPlan,
  RegistryScan,
} from '../models/generation/ProjectGeneration';
import httpClient from '../util/httpClient';
import type {
  GeneratedArtifact,
  GenerationRequest,
  GenerationArtifactType,
} from '../models/generation/Generation';

export const generationApi = {
  async previewStandardContract(selection: ModuleGenerationSelection, signal?: AbortSignal): Promise<ModuleContractPreview> {
    return (await httpClient.post<ModuleContractPreview>('/generation/standard-contract/preview', selection, { signal, timeout: 60000 })).data;
  },
  async previewStandardCore(selection: ModuleGenerationSelection, signal?: AbortSignal): Promise<ProjectGenerationResult> {
    return (await httpClient.post<ProjectGenerationResult>('/generation/standard-core/preview', selection, { signal, timeout: 60000 })).data;
  },
  async plan(request: ProjectGenerationRequest, signal?: AbortSignal): Promise<ProjectPlan> {
    return (
      await httpClient.post<ProjectPlan>('/generation/plan', request, { signal, timeout: 60000 })
    ).data;
  },
  async previewDec01DepartmentReact(request: GenerationRequest, signal?: AbortSignal): Promise<GeneratedArtifact[]> {
    return (await httpClient.post<GeneratedArtifact[]>('/generation/dec01-department-react/preview', request, { signal, timeout: 60000 })).data;
  },
  async previewDec01DepartmentBackend(request: GenerationRequest, signal?: AbortSignal): Promise<GeneratedArtifact[]> {
    return (await httpClient.post<GeneratedArtifact[]>('/generation/dec01-department-backend/preview', request, { signal, timeout: 60000 })).data;
  },
  async previewDec01DepartmentIntegration(request: GenerationRequest, signal?: AbortSignal): Promise<{ fingerprint: string; artifacts: GeneratedArtifact[] }> {
    return (await httpClient.post<{ fingerprint: string; artifacts: GeneratedArtifact[] }>('/generation/dec01-department-integration/preview', request, { signal, timeout: 120000 })).data;
  },
  async downloadDec01DepartmentIntegration(request: GenerationRequest & { expectedFingerprint: string }, signal?: AbortSignal): Promise<Blob> {
    return (await httpClient.post<Blob>('/generation/dec01-department-integration/download', request, { signal, responseType: 'blob', timeout: 120000 })).data;
  },
  async previewDec01DepartmentTable(request: GenerationRequest, signal?: AbortSignal): Promise<GeneratedArtifact> {
    return (await httpClient.post<GeneratedArtifact>('/generation/dec01-department-table/preview', request, { signal, timeout: 60000 })).data;
  },
  async previewDec01DepartmentMetadata(request: GenerationRequest, signal?: AbortSignal): Promise<GeneratedArtifact> {
    return (await httpClient.post<GeneratedArtifact>('/generation/dec01-department-metadata/preview', request, { signal, timeout: 60000 })).data;
  },
  async previewProject(
    request: ProjectGenerationRequest,
    signal?: AbortSignal,
  ): Promise<ProjectGenerationResult> {
    return (
      await httpClient.post<ProjectGenerationResult>('/generation/preview', request, {
        signal,
        timeout: 60000,
      })
    ).data;
  },
  async downloadProject(request: ProjectGenerationRequest, signal?: AbortSignal): Promise<Blob> {
    return (
      await httpClient.post<Blob>('/generation/download', request, {
        signal,
        responseType: 'blob',
        timeout: 120000,
      })
    ).data;
  },
  async scanRegistry(signal?: AbortSignal): Promise<RegistryScan> {
    return (
      await httpClient.post<RegistryScan>(
        '/generation/registry/scan',
        {},
        { signal, timeout: 60000 },
      )
    ).data;
  },
  async applyRegistry(
    expectedFingerprint: string,
    artifactIds: string[],
    signal?: AbortSignal,
  ): Promise<RegistryScan> {
    return (
      await httpClient.post<RegistryScan>(
        '/generation/registry/apply',
        { expectedFingerprint, artifactIds },
        { signal, timeout: 60000 },
      )
    ).data;
  },
  async previewDesign(request: { pageId: number; layoutId: number; expectedRevision: string; relatedSection?: boolean }, schema: boolean, signal?: AbortSignal): Promise<GeneratedArtifact> {
    return (await httpClient.post<GeneratedArtifact>(schema ? '/generation/design-schema/preview' : '/generation/design-component/preview', request, { signal })).data;
  },
  async preview(
    request: GenerationRequest,
    signal?: AbortSignal,
    artifact: GenerationArtifactType = 'FormSchema',
  ): Promise<GeneratedArtifact> {
    const endpoints: Record<
      Exclude<GenerationArtifactType, 'ReactModule' | 'CSharpModule' | 'SqlModule'>,
      string
    > = {
      FormSchema: '/generation/form-schema/preview',
      FormTsx: '/generation/form-tsx/preview',
      TypeScriptModel: '/generation/typescript-model/preview',
      GridSchema: '/generation/grid-schema/preview',
      ReactList: '/generation/react-list/preview',
      ReactDetail: '/generation/react-detail/preview',
    };
    if (artifact === 'ReactModule' || artifact === 'CSharpModule' || artifact === 'SqlModule')
      throw new Error('Use project generation for complete modules.');
    const response = await httpClient.post<GeneratedArtifact>(endpoints[artifact], request, {
      signal,
    });
    return response.data;
  },
};
