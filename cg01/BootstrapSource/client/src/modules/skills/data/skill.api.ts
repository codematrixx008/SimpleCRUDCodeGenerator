import { createCrudApi } from '../../../framework/data/api/crudApi';
import type { SkillEntity, SkillCreateRequest, SkillPatchRequest } from '../model/SkillModel';
import type { SkillDataProvider } from './skill.provider';

export const SkillApiProvider: SkillDataProvider = createCrudApi<
  SkillEntity,
  number,
  SkillCreateRequest,
  SkillPatchRequest
>('/skills');
