import { CountryApiProvider } from './country.api';
import type { CountryDataProvider } from './country.provider';

export const CountryService: CountryDataProvider = CountryApiProvider;
