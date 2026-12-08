import { apiRequest, type RequestOptions } from '../../../framework/data/api/crudApi';
import type { ChoicePage } from '../../appChoices/data/appChoiceCatalog.api';
import type { AppChoiceGroupEntity } from '../model/AppChoiceGroupModel';

export function loadAppChoiceGroups(options?: RequestOptions): Promise<AppChoiceGroupEntity[]> {
  return apiRequest('/app-choice-groups/all', 'GET', undefined, options);
}

export function listAppChoiceGroups(
  page: number,
  pageSize: number,
  search: string,
  options?: RequestOptions,
): Promise<ChoicePage<AppChoiceGroupEntity>> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), search });
  return apiRequest(`/app-choice-groups?${params}`, 'GET', undefined, options);
}
