import { OPTION_SOURCES, sourceParentPolicy, type FilterValue, type SourceKey } from './contracts';
interface SchemaOptions {
  ColumnName: string; ControlType?: string; ComponentType?: string; SourceKey?: string; ActionKey?: string; ManageActionKey?: string;
  ChoiceGroupId?: number; ChoiceValueMode?: 'id' | 'name' | 'code'; Options?: readonly unknown[];
  OptionLoadingMode?: 'eager' | 'lazy'; OptionSearchMode?: 'local' | 'server';
  OptionDependsOn?: Readonly<Record<string, string>>;
}
export function readOptionBinding(field: SchemaOptions, values: Record<string, unknown>) {
  const raw = field.ControlType ?? field.ComponentType ?? '';
  const type = ({ DDL: 'DRP', CHS: 'CMB', GCB: 'CMB', TZP: 'CMB', ELK: 'LKP', CLK: 'LKP', Dropdown: 'DRP', Combobox: 'CMB', Lookup: 'LKP' } as Record<string, string>)[raw] ?? raw;
  if (field.ChoiceGroupId !== undefined && (!Number.isInteger(field.ChoiceGroupId) || field.ChoiceGroupId <= 0 || field.ChoiceGroupId > 2147483647)) throw Error(`Invalid choice group ID: ${field.ColumnName}`);
  const count = Number(Boolean(field.SourceKey)) + Number(Boolean(field.ChoiceGroupId)) + Number(Boolean(field.Options));
  if (count > 1) throw Error(`Conflicting option bindings: ${field.ColumnName}`);
  if (field.ManageActionKey !== undefined && (!field.ManageActionKey.trim() || !field.SourceKey || !['DRP', 'CMB'].includes(type)))
    throw Error(`ManageActionKey requires an entity DRP/CMB: ${field.ColumnName}`);
  if (field.ChoiceGroupId) {
    if (field.ChoiceValueMode && !['id','name','code'].includes(field.ChoiceValueMode)) throw Error(`Invalid choice value mode: ${field.ColumnName}`);
    if (type !== 'DRP' && type !== 'CMB') throw Error(`AppChoices requires DRP/CMB: ${field.ColumnName}`);
    return { kind: 'choice' as const, group: field.ChoiceGroupId, mode: field.ChoiceValueMode ?? 'name', actionKey: field.ActionKey };
  }
  if (field.SourceKey) {
    if (!['DRP', 'CMB', 'LKP'].includes(type) || !OPTION_SOURCES.includes(field.SourceKey as SourceKey)) throw Error(`Invalid entity binding: ${field.ColumnName}`);
    const sourceKey = field.SourceKey as SourceKey;
    const policy = sourceParentPolicy(sourceKey);
    const dependencies = Object.entries(field.OptionDependsOn ?? {});
    if (dependencies.some(([key, parent]) => key !== policy?.key || !parent || parent === field.ColumnName) || policy?.required && !dependencies.length)
      throw Error(`Invalid option parent binding: ${field.ColumnName}`);
    const filters: Record<string, FilterValue> = {};
    let ready = true;
    for (const [filter, parent] of dependencies) {
      const value = values[parent];
      if ((filter === 'countryId' || filter === 'stateId') && (typeof value !== 'number' || !Number.isInteger(value) || value <= 0 || value > 2147483647)) ready = false;
      else if (typeof value !== 'number' && typeof value !== 'string' && typeof value !== 'boolean' || value === '' || (typeof value === 'number' && (!Number.isInteger(value) || value <= 0))) ready = false;
      else filters[filter] = value;
    }
    const loading = field.OptionLoadingMode ?? (type === 'DRP' ? 'eager' : 'lazy');
    const search = field.OptionSearchMode ?? (type === 'DRP' ? 'local' : 'server');
    if (!['eager', 'lazy'].includes(loading) || !['local', 'server'].includes(search) ||
        loading === 'eager' && search === 'server') throw Error(`Unsupported option loading/search combination: ${field.ColumnName}`);
    return { kind: 'entity' as const, sourceKey, actionKey: field.ActionKey, manageActionKey: field.ManageActionKey, filters, ready,
      loading, search };
  }
  return field.Options ? { kind: 'static' as const, options: field.Options } : { kind: 'legacy' as const };
}

/** The form supplies only its active schema; use the existing provider queue, never a second transport. */
export function eagerOptionQueries(fields: readonly (SchemaOptions & { IncludedInForm?: boolean; IsHidden?: boolean; IsDisabled?: boolean })[], values: Record<string, unknown>) {
  return fields.filter(field => field.SourceKey && field.IncludedInForm !== false && !field.IsHidden && !field.IsDisabled)
    .flatMap(field => {
      const binding = readOptionBinding(field, values);
      return binding.kind === 'entity' && binding.ready && binding.loading === 'eager' && binding.search === 'local'
        ? [{ sourceKey: binding.sourceKey, filters: binding.filters, mode: 'list' as const }] : [];
    });
}
