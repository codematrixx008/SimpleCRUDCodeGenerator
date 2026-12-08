import httpClient from '../util/httpClient';
import type { ValidationCatalog } from '../models/Validation';

export const validationsApi = {
  async getCatalog(signal?: AbortSignal): Promise<ValidationCatalog> {
    const response = await httpClient.get<ValidationCatalog>('/validations/catalog', { signal });
    return response.data;
  },
};
