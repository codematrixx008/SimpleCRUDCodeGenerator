/** A view into an existing parent session. No state, fetching or persistence. */
export interface BsEntitySectionSource<T extends object> {
  values: T;
  errors: Record<string, string>;
  setField: <K extends keyof T & string>(name: K, value: T[K]) => void;
  blurField: (name: string) => void;
}
export interface BsEntitySectionBinding<T extends object> {
  values: T;
  errors: Record<string, string>;
  onChange: <K extends keyof T & string>(name: K, value: T[K]) => void;
  onBlur: (name: keyof T & string) => void;
}
export function bsBindEntitySection<T extends object, K extends keyof T & string>(
  source: BsEntitySectionSource<T>, fields: readonly { field: K }[],
): BsEntitySectionBinding<Pick<T, K>> {
  const keys = new Set(fields.map(field => field.field));
  const assertField = (name: string) => {
    if (!keys.has(name as K)) throw Error(`Field is outside this section: ${name}`);
  };
  return {
    values: Object.fromEntries([...keys].map(key => [key, source.values[key]])) as Pick<T, K>,
    errors: Object.fromEntries(Object.entries(source.errors).filter(([key]) => keys.has(key as K))),
    onChange: (name, value) => { assertField(name); source.setField(name, value); },
    onBlur: name => { assertField(name); source.blurField(name); },
  };
}
