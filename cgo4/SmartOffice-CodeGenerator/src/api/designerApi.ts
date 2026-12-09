import httpClient from '../util/httpClient';
import type { DesignerDocument, DesignerGrid, DesignerGridCatalogEntry, DesignerGridRelation, DesignerPage, DesignerSourceFile, DesignerSourceContent } from '../models/designer/DesignerDocument';

export interface DesignerEntityType { EntityTypeId: number; EntityTypeCode: string; EntityTypeName: string }
export interface CrudModuleSummary { CrudModuleID: number; TableID: number; ModuleKey: string; GeneratedSymbol: string; IsDefault: boolean }
export const designerApi = {
  async crudModules(): Promise<CrudModuleSummary[]> {
    return (await httpClient.get<CrudModuleSummary[]>('/designer/crud-modules')).data;
  },
  async entityTypes(): Promise<DesignerEntityType[]> {
    return (await httpClient.get<DesignerEntityType[]>('/designer/entity-types')).data;
  },
  async pages(): Promise<DesignerPage[]> {
    return (await httpClient.get<DesignerPage[]>('/designer/pages')).data;
  },
  async designs(): Promise<DesignerPage[]> {
    return (await httpClient.get<DesignerPage[]>('/designer/designs')).data;
  },
  async sourceFiles(workspaceId: string, pageId: number, signal?: AbortSignal): Promise<DesignerSourceFile[]> {
    return (await httpClient.get<DesignerSourceFile[]>(`/workspaces/${encodeURIComponent(workspaceId)}/design-source/${pageId}`, { signal })).data;
  },
  async sourceFile(workspaceId: string, pageId: number, relativePath: string, signal?: AbortSignal): Promise<DesignerSourceContent> {
    return (await httpClient.get<DesignerSourceContent>(`/workspaces/${encodeURIComponent(workspaceId)}/design-source/${pageId}/file`, { params: { relativePath }, signal })).data;
  },
  async load(pageId: number): Promise<DesignerDocument> {
    return (await httpClient.get<DesignerDocument>(`/designer/pages/${pageId}`)).data;
  },
  async grids(): Promise<DesignerGrid[]> {
    return (await httpClient.get<DesignerGrid[]>('/designer/grids')).data;
  },
  async gridRelations(): Promise<DesignerGridRelation[]> {
    return (await httpClient.get<DesignerGridRelation[]>('/designer/grid-relations')).data;
  },
  async grid(gridId: number): Promise<DesignerGridCatalogEntry> {
    return (await httpClient.get<DesignerGridCatalogEntry>(`/designer/grids/${gridId}`)).data;
  },
  async save(document: DesignerDocument): Promise<DesignerDocument> {
    return (await httpClient.post<DesignerDocument>('/designer/final-save', document, { timeout: 60000 })).data;
  },
};
