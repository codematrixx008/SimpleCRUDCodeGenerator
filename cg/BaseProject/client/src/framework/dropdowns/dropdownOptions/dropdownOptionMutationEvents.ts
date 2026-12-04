import type { SourceKey } from './contracts';
const sources: Readonly<Record<string, readonly SourceKey[]>> = {
  departments: ['Department'], countries: ['Country', 'State', 'City'], states: ['State', 'City'], cities: ['City'],
  skills: ['Skill'], employees: ['EmployeeManager', 'PhoneOwner'], roles: ['Role'],
};
export function affectedOptionSources(path: string, method: string): readonly SourceKey[] {
  const verb = method.toUpperCase();
  const parts = path.split('?')[0].split('/').filter(Boolean);
  if (parts[0] === 'api') parts.shift();
  const [resource, record, action] = parts;
  // Membership changes affect permission-sensitive Role lookups; unrelated user security writes do not.
  if (resource === 'users' && verb === 'POST' && /^\d+$/.test(record ?? '') && action === 'roles' && (parts.length === 3 || parts.length === 4 && parts[3] === 'remove')) return ['Role'];
  if (resource === 'employees' && verb === 'POST' && record === 'delete' && parts.length === 2) return sources.employees;
  if (verb === 'POST' && parts.length === 1 || ['PATCH','PUT','DELETE'].includes(verb) && parts.length === 2 && /^\d+$/.test(record ?? '')) return sources[resource] ?? [];
  return [];
}
