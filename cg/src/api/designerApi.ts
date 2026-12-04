import httpClient from '../util/httpClient';
import type { DesignerDocument, DesignerGrid, DesignerGridCatalogEntry, DesignerGridRelation, DesignerPage } from '../models/designer/DesignerDocument';

export interface DesignerEntityType { EntityTypeId: number; EntityTypeCode: string; EntityTypeName: string }
export const designerApi = {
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
