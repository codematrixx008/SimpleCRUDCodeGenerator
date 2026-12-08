import { bsDateOnlyToISO } from '../../forms/dateOnly';
export const bsIsEmpty = (value: unknown): boolean => value == null ||
  typeof value === 'string' && !value.trim() || Array.isArray(value) && value.length === 0;
export function bsReadField(values: object, path: string): any {
  if (Object.prototype.hasOwnProperty.call(values, path)) return (values as any)[path];
  return path.replace(/\[(\d+)\]/g, '.$1').split('.').reduce<any>((value, key) =>
    value != null && typeof value === 'object' ? value[key] : undefined, values);
}
export function bsWriteField<T extends object>(values: T, path: string, value: unknown): T {
  if (Object.prototype.hasOwnProperty.call(values, path) || !/[.[]/.test(path)) return { ...values, [path]: value };
  const keys = path.replace(/\[(\d+)\]/g, '.$1').split('.');
  const result: any = Array.isArray(values) ? [...values] : { ...values };
  let next = result, old: any = values;
  keys.forEach((key, index) => {
    if (index === keys.length - 1) next[key] = value;
    else { const child = old?.[key]; next[key] = Array.isArray(child) ? [...child] : { ...child }; next = next[key]; old = child; }
  });
  return result;
}
export function bsDateOnly(value: unknown): string {
  if (value instanceof Date && Number.isFinite(value.getTime()))
    return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;
  return bsDateOnlyToISO(typeof value === 'string' ? value : '');
}
export function bsNumeric(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string' || bsIsEmpty(value)) return undefined;
  if (typeof value === 'string' && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return undefined;
  const result = Number(value); return Number.isFinite(result) ? result : undefined;
}
const functionIds = new WeakMap<Function, number>(); let functionId = 0;
export function bsFingerprint(value: unknown): string {
  return JSON.stringify(value, (_key, item) => {
    if (item instanceof RegExp) return { source: item.source, flags: item.flags };
    if (typeof item === 'function') {
      if (!functionIds.has(item)) functionIds.set(item, ++functionId);
      return `fn:${functionIds.get(item)}`;
    }
    if (item && typeof item === 'object' && !Array.isArray(item))
      return Object.fromEntries(Object.keys(item).sort().map(key => [key,item[key]]));
    return item;
  }) ?? '';
}
