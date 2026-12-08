export interface CountryFormValues {
  isoCode: string;
  name: string;
  isActive: boolean;
}

export interface CountryEntity extends CountryFormValues {
  id: number;
}

export type CountryCreateRequest = CountryFormValues;
export type CountryPatchRequest = Partial<CountryFormValues>;

export function emptyCountry(): CountryFormValues {
  return { isoCode: '', name: '', isActive: true };
}
