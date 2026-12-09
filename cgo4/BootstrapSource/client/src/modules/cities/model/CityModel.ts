export interface CityFormValues {
  code: string;
  name: string;
  isActive: boolean;
  stateId: number | null;
}

export interface CityEntity extends CityFormValues {
  id: number;
}

export type CityCreateRequest = CityFormValues;
export type CityPatchRequest = Partial<CityFormValues>;

export function emptyCity(): CityFormValues {
  return { code: '', name: '', isActive: true, stateId: null };
}
