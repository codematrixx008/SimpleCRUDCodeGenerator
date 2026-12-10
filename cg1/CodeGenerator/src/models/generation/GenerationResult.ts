export interface GenerationRequest { pageId: number; expectedRevision: string }
export interface GenerationArtifact { templateId: string; relativePath: string; sha256: string; bytes: number }
export interface GenerationResult {
  scope?: "Page" | "Project"; designPageIds?: number[];
  pageId: number; revision: string; moduleKey: string; outputDirectory: string;
  generatedFileCount: number; artifacts: GenerationArtifact[]; reviewNotes: string[];
  reviewCodes: string[]; validationStatus: string;
}

export interface ProjectScopeEntry { pageId: number; pageKey: string; tableId: number | null; rootKind: string | null; status: 'Candidate' | 'Blocked' | 'Excluded' | 'ReferenceOnly'; reason: string }
export interface ProjectScopeSummary { revision: string; designs: ProjectScopeEntry[]; pages: number; modules: number; components: number; popups: number }
