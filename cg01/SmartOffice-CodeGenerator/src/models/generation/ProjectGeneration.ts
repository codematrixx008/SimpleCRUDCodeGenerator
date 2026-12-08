import type { GeneratedArtifact, GenerationArtifactType, GenerationDiagnostic } from './Generation';

export interface ModuleGenerationSelection {
  moduleId: string;
  pageId: number;
  expectedRevision: string;
}
/** Contract-only preview. It is deliberately not a ProjectPlan and cannot be applied. */
export interface ModuleContractPreview {
  moduleId: string;
  pageId: number;
  tableId: number;
  gridId: number;
  listTabId: number;
  detailTabId: number;
  fingerprint: string;
  artifactPaths: string[];
  visibleFormColumnIds: number[];
  writableCandidateColumnIds: number[];
  physicalColumnCount: number;
  pendingCapabilities: string[];
}
export interface ProjectGenerationRequest {
  modules: ModuleGenerationSelection[];
  design?: { pageId: number; layoutId: number; expectedRevision: string; relatedSection?: boolean };
  artifactTypes: GenerationArtifactType[];
  expectedPlanFingerprint?: string;
  includeRelocationDependencies?: boolean;
  outputMode: 'GeneratedFilesOnly' | 'CompleteTargetProject' | 'CuratedProject';
  scope?: 'SkeletonOnly' | 'SelectedArtifacts' | 'SkeletonAndModules';
}
export interface PlannedArtifact {
  artifact: {
    artifactId: string;
    moduleId: string;
    artifactType: string;
    relativePath: string;
    originalRelativePath: string;
    templateKey: string | null;
    canGenerate: boolean;
  };
  action: 'Generate' | 'Reference';
  baselineConsumers?: string[] | null;
  fileDependencies?: string[] | null;
  requiredSymbols: { symbolId: string; typeOnly: boolean }[];
  imports: {
    specifier: string;
    name: string;
    typeOnly: boolean;
    defaultExport: boolean;
    localName?: string | null;
    symbolId?: string | null;
  }[];
}
export interface ProjectPlan {
  fingerprint: string;
  artifacts: PlannedArtifact[];
  diagnostics: GenerationDiagnostic[];
  relocationImports?:
    | {
        artifactId: string;
        consumerPath: string;
        sourceHash: string;
        originalSpecifier: string;
        proposedSpecifier: string;
        kind: string;
        action: string;
      }[]
    | null;
}
export interface ProjectGenerationResult {
  plan: ProjectPlan;
  artifacts: GeneratedArtifact[];
}
export interface RegistryScan {
  fingerprint: string;
  discoveryNotice?: string | null;
  cSharpSources?:
    | {
        path: string;
        types: {
          name: string;
          namespace: string;
          kind: string;
          accessibility: string;
          containingType?: string | null;
        }[];
        usings: string[];
        parseErrors: number;
      }[]
    | null;
  findings: {
    artifactId: string;
    desiredPath: string;
    status: string;
    candidates: string[];
    canApply: boolean;
    baselineConsumers?: string[] | null;
  }[];
}
