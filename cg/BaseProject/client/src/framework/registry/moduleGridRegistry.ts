import type { BsEnterpriseColumnConfig } from 'my-bs-controls/enterprise-grid';
import { registeredModules, registeredCollections } from './moduleRegistry';
const loadedColumns = new Map<string, BsEnterpriseColumnConfig[]>();
export function registerModuleColumns(key: string, columns: BsEnterpriseColumnConfig[]) {
  loadedColumns.set(key, columns);
}
export function getModuleColumns(name: string): BsEnterpriseColumnConfig[] {
  return loadedColumns.get(name) ?? registeredModules.find(module => module.dataKey === name)?.configs?.list?.columns
    ?? registeredCollections.find(collection => collection.key === name)?.columns ?? [];
}
export function getModuleFields(name: string): string[] {
  return getModuleColumns(name).map(column => column.field);
}
export function isModuleGridConfigured(name: string): boolean {
  return loadedColumns.has(name) || Boolean(registeredModules.find(module => module.dataKey === name)?.configs?.list?.columns)
    || Boolean(registeredCollections.find(collection => collection.key === name)?.columns);
}
