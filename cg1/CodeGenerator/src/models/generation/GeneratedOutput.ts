import type { GenerationResult } from './GenerationResult';
export interface GenerationRunInfo extends GenerationResult { runId: string }
export interface GeneratedFileNode { name: string; relativePath: string; isDirectory: boolean; bytes: number | null; children: GeneratedFileNode[] }
export interface GeneratedFileContent { relativePath: string; content: string; language: 'csharp' | 'typescript' | 'tsx' | 'json' | 'sql' | 'text'; bytes: number }
