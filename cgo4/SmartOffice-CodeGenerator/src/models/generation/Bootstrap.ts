export interface BootstrapPlan {
  planId: string;
  workspaceId: string;
  workspaceRevision: number;
  fingerprint: string;
  baseProjectVersion: string;
  sourceRevision: string;
  targetPath: string;
  fileCount: number;
  totalBytes: number;
  targetExists: boolean;
  expiresUtc: string;
  sourceRoot?: string;
}
export interface BootstrapFile {
  fileId: number;
  relativePath: string;
  sha256: string;
  sizeBytes: number;
  contentKind: 'Text' | 'Binary';
}
export interface BootstrapFileContent {
  file: BootstrapFile;
  content: string | null;
}
export interface BootstrapStatus {
  operationId: string;
  workspaceId: string;
  state: 'Prepared' | 'Copying' | 'Verified' | 'Publishing' | 'Committed' | 'RecoveryRequired' | 'Cancelled' | 'RollingBack' | 'RolledBack';
  running: boolean;
  canCancel: boolean;
  totalFiles: number;
  completedFiles: number;
  totalBytes: number;
  completedBytes: number;
  elapsedMs: number;
  copyMs: number | null;
  verifyMs: number | null;
  error: string | null;
  progressKnown: boolean;
}
