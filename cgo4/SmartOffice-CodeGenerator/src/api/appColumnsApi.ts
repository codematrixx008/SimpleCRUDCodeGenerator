import httpClient from '../util/httpClient';
import type { AppColumn } from '../models/AppColumn';
import type { MetadataChange } from '../models/MetadataChange';

export const appColumnsApi = {
  async getAll(signal?: AbortSignal): Promise<AppColumn[]> {
    const response = await httpClient.get<AppColumn[]>('/appColumns', { signal });
    return response.data;
  },

  async getById(columnId: number, signal?: AbortSignal): Promise<AppColumn> {
    const response = await httpClient.get<AppColumn>(`/appColumns/${columnId}`, { signal });
    return response.data;
  },

  async getByTableId(tableId: number, signal?: AbortSignal): Promise<AppColumn[]> {
    const response = await httpClient.get<AppColumn[]>(`/appTables/${tableId}/columns`, { signal });
    return response.data;
  },
  async saveByTableId(tableId: number, changes: MetadataChange<AppColumn>[]): Promise<AppColumn[]> {
    const response = await httpClient.put<AppColumn[]>(`/appTables/${tableId}/columns`, changes);
    return response.data;
  },
};
