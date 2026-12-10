import httpClient from '../util/httpClient';
import type { AppTable } from '../models/AppTable';
import type { MetadataChange, RegisterTableRequest } from '../models/MetadataChange';

export const appTablesApi = {
  async getAll(signal?: AbortSignal): Promise<AppTable[]> {
    const response = await httpClient.get<AppTable[]>('/appTables', { signal });
    return response.data;
  },

  async getById(tableId: number, signal?: AbortSignal): Promise<AppTable> {
    const response = await httpClient.get<AppTable>(`/appTables/${tableId}`, { signal });
    return response.data;
  },
  async create(input: RegisterTableRequest): Promise<AppTable> {
    const response = await httpClient.post<AppTable>('/appTables', input);
    return response.data;
  },

  async update(input: MetadataChange<AppTable>): Promise<AppTable> {
    const response = await httpClient.put<AppTable>(`/appTables/${input.value.tableId}`, input);
    return response.data;
  },
};
