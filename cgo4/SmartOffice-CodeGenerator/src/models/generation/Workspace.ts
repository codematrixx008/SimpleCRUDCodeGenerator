export const HRMS_BASE_CONTRACT = 'SmartOffice-HRMS-20261201-PendingCutover';
export const AC01_CONTRACT = 'SmartOffice-HRMS-AC01-20261202';
export const BASE_PROJECT_CONTRACT = 'SmartOffice-BaseProject-v1';
export const LEGACY_AR02_CONTRACT = 'SmartOffice-HRMS-AR02-20261202';
export const isBaseProjectContract = (contract?: string) => contract === BASE_PROJECT_CONTRACT || contract === LEGACY_AR02_CONTRACT;
export const isHrmsBaseContract = (contract?: string) => contract === HRMS_BASE_CONTRACT || contract === AC01_CONTRACT || isBaseProjectContract(contract);

export type LocalWorkspaceRequest = Pick<WorkspaceRegistration, 'name' | 'rootPath' | 'mode' | 'outputStorage'>;

export interface LocalWorkspaceStatus {
  generatorLocation: string;
  activeWorkspace: WorkspaceContext | null;
  registered: Pick<WorkspaceContext, 'workspaceId' | 'name' | 'rootPath' | 'mode'>[];
  restoreError: string | null;
  defaultProjectRoot?: string | null;
  defaultOutputRoot?: string | null;
}

export interface WorkspaceRegistration {
  name: string;
  rootPath: string;
  mode: 'New' | 'Existing' | 'GenerationOnly';
  outputStorage?: 'LocalFolder' | 'Managed';
  targetContract: string;
  metadataScope: string;
}

export interface WorkspaceContext extends WorkspaceRegistration {
  workspaceId: string;
  revision: number;
  projectId?: string;
  readiness?: string;
  overrides: { modules: Record<string, string>; artifacts: Record<string, string> };
}

export interface WorkspaceValidation {
  canonicalRoot: string;
  metadataScope: string;
  notice: string;
}

export interface WorkspaceChange {
  changeId: string;
  artifactId: string;
  relativePath: string;
  status: string;
  contentKind: 'Text' | 'Binary';
  operation?: 'Write' | 'Retire';
  currentHash: string | null;
  generatedHash: string;
  currentContent: string | null;
  generatedContent: string;
  mergedContent: string | null;
  baselineContent: string | null;
  requiredChangeIds: string[];
  groupId?: string | null;
}

export interface WorkspaceChangeSet {
  previewId: string;
  workspaceId: string;
  workspaceRevision: number;
  fingerprint: string;
  planFingerprint: string;
  expiresUtc: string;
  changes: WorkspaceChange[];
  diagnostics: { code: string; severity: string; message: string; groupId?: string | null }[];
  scope?: 'Page' | 'Project' | null;
  groups?: {groupId:string; pageIds:number[]; changeIds:string[]}[] | null;
}

export interface WorkspaceResolution {
  changeId: string;
  choice: 'Automatic' | 'KeepCurrent' | 'AcceptGenerated' | 'UseMerged' | 'ReviewedMerge';
  mergedContent?: string;
}

export interface WorkspaceReceipt {
  transactionId: string;
  state: string;
  created: number;
  updated: number;
  skipped: number;
  conflicted: number;
  retired?: number;
  buildStatus: string;
  completedUtc: string;
}

export interface WorkspaceHistory {
  transactionId: string;
  state: string;
  startedUtc: string;
  receipt: WorkspaceReceipt | null;
  rollbackOf: string | null;
  scope?: string | null;
}

export interface WorkspaceRollbackPreview {
  transactionId: string;
  fingerprint: string;
  paths: string[];
  conflicts: string[];
  supportsSelection?: boolean;
}

export interface DepartmentWorkspaceReview {
  workspaceId: string;
  workspaceRevision: number;
  integrationFingerprint: string;
  workspaceFingerprint: string;
  requiresCompleteInstall: boolean;
  entries: { relativePath: string; ownership: string; status: string; currentHash: string | null; proposedHash: string; canApply: boolean }[];
}
