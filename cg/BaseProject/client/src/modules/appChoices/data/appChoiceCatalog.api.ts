import { apiRequest, type RequestOptions } from '../../../framework/data/api/crudApi';
import type { AppChoiceEntity, ChoiceUsage } from '../model/AppChoiceModel';

export interface ChoicePage<T> {
  rows: T[];
  totalCount: number;
  hasMore: boolean;
}

export function listAppChoices(
  query: {
    groupId?: number;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {},
  options?: RequestOptions,
): Promise<ChoicePage<AppChoiceEntity>> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return apiRequest(`/app-choices?${params}`, 'GET', undefined, options);
}

export function getChoiceUsage(groupId: number, name: string, options?: RequestOptions): Promise<ChoiceUsage> {
  const params = new URLSearchParams({ groupId: String(groupId), name });
  return apiRequest(`/app-choices/usage?${params}`, 'GET', undefined, options);
}
