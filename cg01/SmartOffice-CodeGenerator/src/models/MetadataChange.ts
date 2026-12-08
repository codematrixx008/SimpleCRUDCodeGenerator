import type { AppColumn } from './AppColumn';
import type { AppTable } from './AppTable';

export interface MetadataChange<T> {
  original: T | null;
  value: T;
}

export interface RegisterTableRequest {
  table: AppTable;
  primaryColumn: AppColumn;
}
