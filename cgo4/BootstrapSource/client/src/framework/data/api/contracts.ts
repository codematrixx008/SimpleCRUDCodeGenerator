import type { LegacyEmployeeRecord as Employee } from '../legacyEmployeeContracts';
import type { GenericCollection } from '../appData.types';
import type { BsEnterpriseGridRow } from 'my-bs-controls/enterprise-grid';
import type { AppGridQuery } from '../../pageFramework/grid/appGridQuery';
export type { AppGridQuery } from '../../pageFramework/grid/appGridQuery';
import type { BsEnterpriseGridMode } from 'my-bs-controls/enterprise-grid';
export type { BsEnterpriseGridMode } from 'my-bs-controls/enterprise-grid';
export interface AppDataContext {
  source: 'local' | 'server';
  baseUrl: string;
  scopeKey: string;
  gridMode: BsEnterpriseGridMode;
  recordNavigation: boolean;
}
export const DEFAULT_DATA_CONTEXT: AppDataContext = {
  source: 'local',
  baseUrl: '/api',
  scopeKey: 'demo',
  gridMode: 'client-pagination',
  recordNavigation: false,
};
/** One canonical Grid API DTO for Employee and all modules. */

/** Legacy name retained for existing RTK endpoint type references. */
export type ScopedGridQuery = AppGridQuery;
export interface AppGridPage {
  rows: BsEnterpriseGridRow[];
  totalCount: number;
  hasMore?: boolean;
}
export interface DetailArgs {
  scopeKey: string;
  id: string;
}
export interface VersionedEmployee extends Employee {
  recordVersion: string;
}
export type EmployeePatch = Partial<
  Pick<Employee, 'fields' | 'phones' | 'emails' | 'addresses' | 'household' | 'gridDemo'>
>;
export interface EmployeeSaveArgs extends DetailArgs {
  expectedVersion: string;
  changes: EmployeePatch;
}
export interface AdjacentArgs extends Omit<ScopedGridQuery, 'page' | 'pageSize'> {
  id: string;
}
export interface AdjacentResult {
  previousId: string | null;
  nextId: string | null;
  index: number;
  totalCount: number;
}
export type DetailResolution =
  | { status: 'updated'; id: string; recordVersion: string; data: VersionedEmployee }
  | { status: 'not_modified'; id: string; recordVersion: string }
  | { status: 'not_found'; id: string };
export interface AppCapabilities {
  writable: boolean;
  export: boolean;
  versionedDetails: boolean;
}
export function isCompleteEmployee(value: unknown, id?: string): value is VersionedEmployee {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<VersionedEmployee>;
  return (
    typeof row.id === 'string' &&
    (!id || row.id === id) &&
    typeof row.recordVersion === 'string' &&
    !!row.recordVersion &&
    !!row.fields &&
    typeof row.fields === 'object' &&
    !Array.isArray(row.fields) &&
    Object.values(row.fields).every((value) => typeof value === 'string') &&
    [row.phones, row.emails, row.addresses, row.household].every(Array.isArray)
  );
}
export type AppModules = GenericCollection;

export interface CollectionArgs {
  scopeKey: string;
  moduleId: number;
}
export interface CollectionSaveArgs extends CollectionArgs {
  rows: import('../appData.types').GenericRecord[];
}

export interface OwnedCollectionMutation {
  scopeKey: string;
  moduleId: number;
  contextIds: Record<string, string>;
  operation: 'create' | 'patch' | 'delete';
  id?: string;
  ids?: readonly string[];
  expectedVersion?: string;
  values?: Record<string, unknown>;
}
export interface OwnedCollectionSnapshot {
  rows: import('../appData.types').GenericRecord[];
  record?: import('../appData.types').GenericRecord;
  contextLinks: NonNullable<import('../appData.types').StoreState['contextLinks']>;
}
