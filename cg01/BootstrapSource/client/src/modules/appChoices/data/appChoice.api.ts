import { createCrudApi } from '../../../framework/data/api/crudApi';
import type { AppChoiceEntity, AppChoiceWrite } from '../model/AppChoiceModel';
import type { AppChoiceDataProvider } from './appChoice.provider';

export const AppChoiceApiProvider: AppChoiceDataProvider = createCrudApi<
  AppChoiceEntity,
  number,
  AppChoiceWrite,
  Partial<AppChoiceWrite>
>('/app-choices');
