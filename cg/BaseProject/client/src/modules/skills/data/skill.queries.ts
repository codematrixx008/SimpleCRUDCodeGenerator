import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { appApi } from '../../../framework/data/api/appApi';
import { SkillService } from './skill.service';
import type { SkillEntity, SkillCreateRequest, SkillPatchRequest } from '../model/SkillModel';

const grid = { type: 'GridById' as const, id: String(APPLICATION_GRID_IDS.skillList) };
const detail = (id: number) => ({ type: 'BusinessDetail' as const, id: `skill:${id}` });
const failure = crudQueryError;

export const skillApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    getSkill: builder.query<SkillEntity, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await SkillService.get(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      providesTags: (_result, _error, id) => [detail(id)],
    }),
    addSkill: builder.mutation<SkillEntity, SkillCreateRequest>({
      async queryFn(values, { signal }) {
        try {
          return { data: await SkillService.create(values, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result) => (result ? [grid] : []),
    }),
    saveSkill: builder.mutation<SkillEntity, { id: number; changes: SkillPatchRequest }>({
      async queryFn({ id, changes }, { signal }) {
        try {
          return { data: await SkillService.update(id, changes, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, { id }) => (result ? [grid, detail(id)] : []),
    }),
    deleteSkill: builder.mutation<{ ok: boolean }, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await SkillService.remove(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, id) => (result ? [grid, detail(id)] : []),
    }),
  }),
});

export const {
  useGetSkillQuery,
  useAddSkillMutation,
  useSaveSkillMutation,
  useDeleteSkillMutation,
} = skillApi;
