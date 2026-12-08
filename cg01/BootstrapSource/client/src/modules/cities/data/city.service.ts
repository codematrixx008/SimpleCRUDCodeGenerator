import { CityApiProvider } from './city.api';
import type { CityDataProvider } from './city.provider';

export const CityService: CityDataProvider = CityApiProvider;
