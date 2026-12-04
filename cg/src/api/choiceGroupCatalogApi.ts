import httpClient from '../util/httpClient';

export interface ChoiceGroupCatalogEntry {
  id: number;
  groupKey: string;
  groupName: string;
  isActive: boolean;
}

export const choiceGroupCatalogApi = {
  async getAll(signal?: AbortSignal): Promise<ChoiceGroupCatalogEntry[]> {
    const response = await httpClient.get<ChoiceGroupCatalogEntry[]>('/metadata/choice-groups', { signal });
    return response.data;
  },
};
