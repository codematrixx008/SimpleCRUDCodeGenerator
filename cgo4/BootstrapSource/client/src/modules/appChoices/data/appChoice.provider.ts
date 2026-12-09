import type { CrudService } from '../../../framework/data/api/crudApi';
import type { AppChoiceEntity, AppChoiceWrite } from '../model/AppChoiceModel';

export type AppChoiceDataProvider = CrudService<
  AppChoiceEntity,
  number,
  AppChoiceWrite,
  Partial<AppChoiceWrite>
>;
