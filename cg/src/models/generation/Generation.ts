export type GenerationArtifactType =
  | 'FormSchema'
  | 'FormTsx'
  | 'TypeScriptModel'
  | 'GridSchema'
  | 'ReactList'
  | 'ReactDetail'
  | 'ReactModule'
  | 'CSharpModule'
  | 'SqlModule';

export interface GenerationRequest {
  pageId: number;
  childTabId: number;
  expectedRevision: string;
}
export interface GenerationDiagnostic {
  code: string;
  severity: string;
  message: string;
}
export interface GeneratedArtifact {
  artifactType: string;
  relativePath: string;
  content: string;
  templateVersion: string;
  contentHash: string;
  fieldCount: number;
  originalContent: string | null;
  originalHash: string | null;
  metadataFingerprint: string;
  diagnostics: GenerationDiagnostic[];
}
