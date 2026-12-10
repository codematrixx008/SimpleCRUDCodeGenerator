import httpClient from '../util/httpClient';
import type { DesignerDocument, DesignerGrid, DesignerGridCatalogEntry, DesignerGridRelation, DesignerPage } from '../models/designer/DesignerDocument';

export interface DesignerEntityType { EntityTypeId: number; EntityTypeCode: string; EntityTypeName: string }
export interface CrudModuleSummary { CrudModuleID: number; TableID: number; ModuleKey: string; GeneratedSymbol: string; IsDefault: boolean }
export interface CrudModuleCreateRequest {
  TableID: number; ModuleKey: string; GeneratedSymbol: string; IsDefault: boolean;
  Policy: { Version: 1; CreateColumnIds: number[]; UpdateColumnIds: number[]; RequiredInsertColumnIds: number[] };
}
export const designerApi = {
  async crudModuleCapability(): Promise<{ Installed: boolean }> {
    return (await httpClient.get<{ Installed: boolean }>('/designer/crud-modules/capability')).data;
  },
  async createCrudModule(request: CrudModuleCreateRequest): Promise<CrudModuleSummary> {
    return (await httpClient.post<CrudModuleSummary>('/designer/crud-modules', request)).data;
  },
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
