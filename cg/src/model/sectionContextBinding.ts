export interface SectionContextBinding {
  Name: string;
  ValueSource: 'ParentKey' | 'ResolvedOwnerTypeId';
  ValueType: 'Int32' | 'String';
}
export function validateContextBindings(value: unknown): SectionContextBinding[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 16) throw new Error('Invalid context binding collection.');
  const names = new Set<string>();
  return value.map(row => {
    if (!row || typeof row !== 'object' || typeof row.Name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(row.Name) || ['__proto__','prototype','constructor'].includes(row.Name) || names.has(row.Name) ||
        !['ParentKey','ResolvedOwnerTypeId'].includes(row.ValueSource) || !['Int32','String'].includes(row.ValueType) ||
        (row.ValueSource === 'ResolvedOwnerTypeId' && row.ValueType !== 'Int32')) throw new Error('Invalid or duplicate context binding.');
    names.add(row.Name);
    return {Name:row.Name, ValueSource:row.ValueSource, ValueType:row.ValueType};
  });
}
