import { useState } from 'react';
import type { BsEntityCreateCommit } from './BsEntityContracts';
import { useBsEntityFormSession, type EntityFieldDefinition } from './useBsEntityFormSession';

/** Create uses the same draft engine. A session key is never a persisted entity ID. */
export function useBsEntityCreate<TCreate extends object, TEntity>(options: {
  sessionKey: string;
  initial: TCreate;
  schema: readonly EntityFieldDefinition[];
  validate?: (request: TCreate) => Record<string, string>;
  commit: BsEntityCreateCommit<TCreate, TEntity>;
  invalid: (count: number) => void;
  failed?: (error: unknown) => void;
}) {
  const [accepted, setAccepted] = useState<{ key: string; entity: TEntity } | null>(null);
  const form = useBsEntityFormSession<TCreate>({
    recordKey: options.sessionKey, values: options.initial,
    schema: options.schema, validate: options.validate, invalid: options.invalid, failed: options.failed,
    commit: async (_patch, context) => {
      const request = context.values;
      if (options.commit.kind === 'return') {
        await options.commit.onApply(request);
        return { ok: true, values: request };
      }
      const result = await options.commit.create(request);
      if (!result.ok) {
        if (result.message) options.failed?.(new Error(result.message));
        return result;
      }
      setAccepted({ key: options.sessionKey, entity: result.value });
      return { ok: true, values: request };
    },
  });
  return { ...form, get isDirty() { return form.isDirty; },
    entity: accepted?.key === options.sessionKey ? accepted.entity : undefined };
}
