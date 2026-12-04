import type { ReactNode } from 'react';
import type { SchemaFormFieldInput } from '../../../../forms/SchemaFormDef';
import { BsSchemaFormScope } from '../../../../forms/SchemaFormContext';
import { BsControlProvider, type BsControlDefaults } from '../BsCommon/BsControlConfig';
import { BsFormProvider, type BsFormProviderProps } from '../BsCommon/BsFormBinding';

/** Public convenience API; preserves the separate existing BS contexts. */
type WithoutChildren<T> = T extends unknown ? Omit<T, 'children'> : never;
export interface BsFieldScopeProps<T extends object> {
  controls?: BsControlDefaults;
  /** Optional metadata; nested BsFieldScopes inherit unless they specify their own schema. */
  schema?: readonly SchemaFormFieldInput<T>[];
  form?: WithoutChildren<BsFormProviderProps<T>>;
  children: ReactNode;
}
export function BsFieldScope<T extends object>({ controls, form, schema, children }: BsFieldScopeProps<T>) {
  return (
    <BsSchemaFormScope schema={schema}>
    <BsControlProvider defaults={controls}>
      {form ? <BsFormProvider<T> {...(form as BsFormProviderProps<T>)}>{children}</BsFormProvider> : children}
    </BsControlProvider>
    </BsSchemaFormScope>
  );
}
