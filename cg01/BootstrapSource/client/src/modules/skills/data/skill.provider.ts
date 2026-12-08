import type { CrudService } from '../../../framework/data/api/crudApi';
import type { SkillEntity, SkillCreateRequest, SkillPatchRequest } from '../model/SkillModel';

export type SkillDataProvider = CrudService<
  SkillEntity,
  number,
  SkillCreateRequest,
  SkillPatchRequest
>;
