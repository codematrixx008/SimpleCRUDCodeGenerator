export interface StateFormValues {
  code: string;
  name: string;
  isActive: boolean;
  countryId: number | null;
}

export interface StateEntity extends StateFormValues {
  id: number;
}

export type StateCreateRequest = StateFormValues;
export type StatePatchRequest = Partial<StateFormValues>;

export function emptyState(): StateFormValues {
  return { code: '', name: '', isActive: true, countryId: null };
}
