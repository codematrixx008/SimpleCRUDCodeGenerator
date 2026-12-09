import { BsFormProvider } from '../../validation/context/BsFormProvider';
import type { BsPageAction } from '../toolbar/BsPageToolbar';
import type { ReactNode } from 'react';
import { useBsPageContext, useBsPageHeader, useBsPendingPage, useBsPageActions, type BsPageHeading } from '../runtime/BsPageRuntime';
import { useBsEntityDetails } from './useBsEntityDetails';
import { useBsEntitySource } from './useBsEntitySource';
import type { BsEntityBinding, BsEntityCommit, BsEntitySource } from './BsEntityContracts';

type Entity = object;
type DetailState<TEntity extends Entity, TFields extends object> = {
  record: TEntity;
  form: ReturnType<typeof useBsEntityDetails<TEntity, TFields>>;
};
export interface BsManagedDetailsProps<TEntity extends Entity, TFields extends object> {
  source: BsEntitySource<TEntity>;
  binding: BsEntityBinding<TEntity, TFields>;
  commit: BsEntityCommit<TEntity>;
  headings?: BsPageHeading[];
  saveAction?: Omit<BsPageAction, 'onClick'>;
  render: (state: DetailState<TEntity, TFields>) => ReactNode;
  renderLoading?: () => ReactNode;
  renderError?: (error: Error, retry: () => void) => ReactNode;
  invalid?: (errors: Record<string, string>) => void;
  failed?: (error: unknown) => void;
}
type SimpleDetailsProps = { children: ReactNode; headings?: BsPageHeading[]; source?: never };

/** Backward-compatible heading boundary or managed Detail lifecycle. Neither adds DOM. */
export function BsModuleDetailPage<TEntity extends Entity, TFields extends object>(
  props: SimpleDetailsProps | BsManagedDetailsProps<TEntity, TFields>,
) {
  useBsPageHeader(props.headings);
  return props.source ? <ManagedDetails {...props} /> : <>{props.children}</>;
}
function ManagedDetails<TEntity extends Entity, TFields extends object>(props: BsManagedDetailsProps<TEntity, TFields>) {
  const page = useBsPageContext();
  const { record, loading, error, retry } = useBsEntitySource(props.source, props.binding.getRecordId);
  const recordKey = record ? (props.binding.getRecordId?.(record) ?? (record as { id?: string | number }).id) : undefined;
  const form = useBsEntityDetails<TEntity, TFields>({
    ...props.binding, record, recordId: page.recordId ?? '', scopeKey: JSON.stringify([page.scopeKey, props.source.scopeKey ?? '',
      recordKey ?? (props.source.kind === 'byId' ? props.source.recordId : '')]),
    submitUnchanged: props.commit.kind === 'return',
    persist: async (value, context) => {
      if (props.commit.kind === 'return') {
        await props.commit.onApply(value);
        return { ok: true, value };
      }
      const result = await props.commit.persist(value, context);
      if (!result.ok && result.message) props.failed?.(new Error(result.message));
      return result;
    },
    invalid: props.invalid, failed: props.failed,
  });
  useBsPendingPage(page.scopeKey, {
    isDirty: () => form.isDirty,
    save: () => record ? form.save() : false,
    discard: form.discard,
  });
  if (error) return props.renderError?.(error, retry) ?? <p role="alert">{error.message}</p>;
  if (loading || !record || !form.model) return props.renderLoading?.() ?? null;
  return <BsFormProvider form={form.validation} idPrefix={props.binding.idPrefix} recordKey={String(recordKey)} fieldAdapters={props.binding.fieldAdapters}>
    {props.saveAction && <BsManagedSaveAction action={props.saveAction} save={form.save} dirty={form.isDirty} saving={form.isSaving} />}
    {props.render({ record, form })}
  </BsFormProvider>;
}

function BsManagedSaveAction({ action, save, dirty, saving }: {
  action: Omit<BsPageAction, 'onClick'>; save: () => Promise<boolean>; dirty: boolean; saving: boolean;
}) {
  useBsPageActions([{ ...action, disabled: Boolean(action.disabled || !dirty || saving), onClick: () => { void save(); } }]);
  return null;
}
