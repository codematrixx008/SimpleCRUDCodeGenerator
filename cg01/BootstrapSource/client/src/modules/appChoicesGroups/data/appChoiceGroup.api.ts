import { createCrudApi } from '../../../framework/data/api/crudApi';
import type { AppChoiceGroupEntity, AppChoiceGroupWrite } from '../model/AppChoiceGroupModel';
import type { AppChoiceGroupDataProvider } from './appChoiceGroup.provider';

export const AppChoiceGroupApiProvider: AppChoiceGroupDataProvider = createCrudApi<
  AppChoiceGroupEntity,
  number,
  AppChoiceGroupWrite,
  Partial<AppChoiceGroupWrite>
>('/app-choice-groups');
