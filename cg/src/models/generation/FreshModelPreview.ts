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
  pageId: number;
  metadataRevision: string;
  files: ModelPreviewChange[];
  reviewNotes: string[];
  registrations?: RegistrationDecision[] | null;
  hostFingerprint?: string | null;
  canApply: boolean;
  approval?: WorkspaceChangeSet | null;
}
