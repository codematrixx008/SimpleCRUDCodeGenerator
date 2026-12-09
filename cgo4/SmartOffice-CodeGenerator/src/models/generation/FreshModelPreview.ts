import type { WorkspaceChangeSet } from './Workspace';

export type ModelPreviewStatus = 'New' | 'Modified' | 'Unchanged' | 'Untracked' | 'PreserveDeveloperChange' | 'Merge' | 'Conflict' | 'DeletedExternally' | 'Retire';
export interface ModelPreviewChange {
  templateId: string;
  relativePath: string;
  status: ModelPreviewStatus;
  originalContent: string | null;
  generatedContent: string;
  originalHash: string | null;
  generatedHash: string;
  changeId?: string | null;
  mergedContent?: string | null;
  baselineContent?: string | null;
  ownership?: string | null;
  ownerDesignPageId?: number | null;
  contributorPageIds?: number[] | null;
}
export interface RegistrationDecision {
  relativePath: string;
  status: 'Reused' | 'Proposed' | 'Review' | 'Blocked' | 'Conflict';
  message: string;
  dependencies: string[];
}
export interface WorkspaceModelPreview {
  workspaceId: string;
  workspaceRevision: number;
  targetRoot: string;
  pageId: number | null;
  metadataRevision: string;
  files: ModelPreviewChange[];
  reviewNotes: string[];
  registrations?: RegistrationDecision[] | null;
  hostFingerprint?: string | null;
  canApply: boolean;
  approval?: WorkspaceChangeSet | null;
  scope?: 'Page' | 'Project';
  designs?: {pageId:number; pageKey:string; tableId:number|null; rootKind:string|null; status:string; reason:string}[] | null;
  dependencies?: {from:string; to:string; kind:string}[] | null;
  mode?: 'GenerationOnly' | null;
  emissionProfile?: string | null;
  emissionProfileHash?: string | null;
  outputPlan?: GenerationOnlyPlan | null;
  targetIntegrationStatus?: 'NotVerified' | null;
  canExport?: boolean;
  canPublish?: boolean;
  projectIssues?: {code:string; message:string; pageId?:number|null}[] | null;
}

export interface GenerationOnlyIntent {
  selectedPageIds?: number[];
  retirePageIds?: number[];
  includeSql?: boolean;
  scope: 'WorkspaceChanges' | 'AllEligible' | 'IncludedOnly';
  includePageIds: number[];
}
export interface GenerationOnlyPlan {
  metadataFingerprint: string;
  roots: { pageId: number; pageKey: string; reasons: string[] }[];
  retirementReviewPageIds: number[];
  blockedPageIds: number[];
  catalog: { pageId: number; pageKey: string; status: string; reason: string }[];
}
