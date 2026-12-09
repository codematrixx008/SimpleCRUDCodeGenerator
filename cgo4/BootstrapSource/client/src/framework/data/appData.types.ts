import type { LegacyEmployeeRecord } from './legacyEmployeeContracts';
/** Host aggregate and collection contracts; business record definitions remain module-owned. */
export interface GenericRecord { id: string; [key: string]: string }
export type GenericCollection = Record<string, GenericRecord[]>;
export interface StoreState {
  employees: LegacyEmployeeRecord[];
  modules: GenericCollection;
  /** Local demo owner links extend the existing relationship declarations and persist with the same state. */
  contextLinks?: Record<string, { sourceId: string; targetId: string }[]>;
}
