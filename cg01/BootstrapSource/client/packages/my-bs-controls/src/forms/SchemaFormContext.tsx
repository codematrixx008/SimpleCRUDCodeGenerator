import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useBsMessages } from '../localization/BsMessagesProvider';
import type { SchemaFormDef, SchemaFormFieldInput } from './SchemaFormDef';
import { normalizeSchemaFormField } from './normalizeSchemaFormField';

export type AnySchemaFormField = SchemaFormDef<any>;
export type SchemaLookup = ReadonlyMap<string, AnySchemaFormField>;
const SchemaContext = createContext<SchemaLookup | null>(null);

/** A metadata-only context. No values, dirty state, errors or form lifecycle. */
export function BsSchemaFormScope({ schema, children }: {
  schema?: readonly SchemaFormFieldInput<any>[];
  children: ReactNode;
}) {
  const inherited = useContext(SchemaContext);
  const translate = useBsMessages();
  const local = useMemo<SchemaLookup | null>(() => {
    if (schema === undefined) return null;
    const indexed = new Map<string, AnySchemaFormField>();
    for (const input of schema) {
      const entry = normalizeSchemaFormField(input);
      if (indexed.has(entry.ColumnName))
        throw new Error(`Duplicate SchemaFormDef ColumnName: ${entry.ColumnName}`);
      indexed.set(entry.ColumnName, entry.LabelKey
        ? { ...entry, ColumnHeader: translate(entry.LabelKey, entry.ColumnHeader) }
        : entry);
    }
    return indexed;
  }, [schema, translate]);
  return <SchemaContext.Provider value={schema === undefined ? inherited : local}>{children}</SchemaContext.Provider>;
}

/** The enclosing schema is optional, and an unmatched field falls back to legacy behavior. */
export function useSchemaFormField(fieldName?: string): AnySchemaFormField | undefined {
  const schema = useContext(SchemaContext);
  return fieldName === undefined ? undefined : schema?.get(fieldName);
}

export function useSchemaFieldHidden(fieldName?: string): boolean {
  return useSchemaFormField(fieldName)?.IsHidden === true;
}
