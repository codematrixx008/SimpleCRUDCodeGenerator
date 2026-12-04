import type { BsTabId } from '../../registry';
export interface BsUrlWorkspace {
  key: string;
  defaultParentId?: BsTabId;
  /** Optional host-declared membership; defaults alone do not restrict a workspace. */
  allowedParentIds?: readonly BsTabId[];
}
export interface BsUrlLeaf { id: BsTabId; aliases?: readonly string[]; requiresRecord?: boolean; acceptsRecord?: boolean; visible?: boolean; disabled?: boolean }
export interface BsUrlParent { id: BsTabId; aliases?: readonly string[]; defaultChildId: BsTabId; children: readonly BsUrlLeaf[]; contextKey?: string; visible?: boolean; disabled?: boolean }
export interface BsUrlRegistry {
  workspaces: readonly BsUrlWorkspace[];
  parents: readonly BsUrlParent[];
  contextKeys: readonly string[];
  maxIdLength?: number;
  maxUrlLength?: number;
}
export interface BsUrlWorkspaceLocation { kind: 'workspace'; workspace: string; contextIds: Record<string,string> }
export interface BsUrlTabLocation { kind: 'tab'; workspace: string; parentId: BsTabId; childId: BsTabId; recordId: string | null; contextIds: Record<string,string> }
export type BsUrlLocation = BsUrlWorkspaceLocation | BsUrlTabLocation;
export interface BsUrlError { status: 400 | 403 | 404; code: string; message: string }
export type BsUrlParseResult = { ok: true; location: BsUrlLocation; canonicalUrl: string } | { ok: false; error: BsUrlError };
