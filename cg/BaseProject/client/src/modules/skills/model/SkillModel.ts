export interface SkillFormValues {
  code: string;
  name: string;
  isActive: boolean;
  applicationAreas: string[];
}

export interface SkillEntity extends SkillFormValues {
  id: number;
}

export type SkillCreateRequest = SkillFormValues;
export type SkillPatchRequest = Partial<SkillFormValues>;

export function emptySkill(): SkillFormValues {
  return { code: '', name: '', isActive: true, applicationAreas: [] };
}
