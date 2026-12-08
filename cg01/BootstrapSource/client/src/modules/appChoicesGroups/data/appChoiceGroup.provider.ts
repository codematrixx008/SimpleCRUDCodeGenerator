import type { CrudService } from '../../../framework/data/api/crudApi';
import type { AppChoiceGroupEntity, AppChoiceGroupWrite } from '../model/AppChoiceGroupModel';

export type AppChoiceGroupDataProvider = CrudService<
  AppChoiceGroupEntity,
  number,
  AppChoiceGroupWrite,
  Partial<AppChoiceGroupWrite>
>;
