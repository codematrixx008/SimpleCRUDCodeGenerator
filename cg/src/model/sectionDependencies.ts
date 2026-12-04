// The approved existing hook-backed section contract; no module registry.
export const dependencyRoles = ['FormHook','FormSessionProps','FormSchema','Stylesheet','EntityModel','FormValues','EmptyValues','RecordService','DeleteMutation','OwnerHeaders'] as const;
export type DependencyRole = typeof dependencyRoles[number];
export interface SectionDependency { Role: DependencyRole; Path: string; Export?: string; CssPrefix?: string; OwnerColumnID?: number; OwnerTypeColumnID?: number; OwnerArgument?: string }
const identifier = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(v) && !['__proto__','prototype','constructor'].includes(v);
const id = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= 2147483647;
export function validateSectionDependencies(value: unknown): SectionDependency[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 10) throw Error('Invalid section dependencies.');
  if (!value.length) return undefined;
  const seen = new Set<string>();
  const rows = value.map((row: SectionDependency) => {
    if (!row || !dependencyRoles.includes(row.Role) || seen.has(row.Role) || typeof row.Path !== 'string' || !/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:ts|tsx|css)$/.test(row.Path) || row.Path.split('/').some(p=>p.startsWith('.'))) throw Error('Invalid or duplicate section dependency.');
    seen.add(row.Role);
    if (row.Role === 'Stylesheet' ? !row.Path.endsWith('.css') || typeof row.CssPrefix !== 'string' || !/^bs-[a-z][a-z0-9-]{0,63}$/.test(row.CssPrefix) : row.Path.endsWith('.css') || !identifier(row.Export)) throw Error('Invalid dependency export or stylesheet prefix.');
    if (row.Role === 'EmptyValues' && (!id(row.OwnerColumnID) || (row.OwnerTypeColumnID !== undefined && (!id(row.OwnerTypeColumnID) || row.OwnerTypeColumnID === row.OwnerColumnID)))) throw Error('Invalid declared owner columns.');
    if (row.Role === 'DeleteMutation' && (!identifier(row.OwnerArgument) || row.OwnerArgument==='id')) throw Error('Invalid delete owner argument.');
    return {Role:row.Role,Path:row.Path,...(row.Role==='Stylesheet'?{CssPrefix:row.CssPrefix}:{Export:row.Export}),...(row.Role==='EmptyValues'?{OwnerColumnID:row.OwnerColumnID,...(row.OwnerTypeColumnID!==undefined?{OwnerTypeColumnID:row.OwnerTypeColumnID}:{})}:{}),...(row.Role==='DeleteMutation'?{OwnerArgument:row.OwnerArgument}:{})};
  });
  const factory=rows.find(d=>d.Role==='EmptyValues');
  for (const role of dependencyRoles.slice(0,9)) if (!seen.has(role)) throw Error('Missing section dependency: '+role);
  if (seen.has('OwnerHeaders') !== (factory?.OwnerTypeColumnID !== undefined)) throw Error('OwnerHeaders must match discriminator binding.');
  return rows;
}
