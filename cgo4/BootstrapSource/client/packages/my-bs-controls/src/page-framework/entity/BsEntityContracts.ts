import type { BsIssue } from '../../validation/core/validation.types';
import type { BsFormFieldAdapters } from '../../components/controls/basecontrol/BsCommon/BsFormBinding';
import type { DetailsSection, DetailsSaveContext } from './useBsEntityDetails';

/** Input and commit are independent: supplied records never require a loader. */
export type BsEntitySource<TEntity> =
  | { kind: 'supplied'; value: TEntity; scopeKey?: string }
  | { kind: 'byId'; recordId: string; scopeKey: string;
      load: (id: string, signal: AbortSignal) => Promise<TEntity> };

export type BsEntitySaveResult<TEntity> =
  | { ok: true; value: TEntity; revision?: string }
  | { ok: false; errors?: Record<string, string>; issues?: readonly BsIssue[]; message?: string };

export type BsEntityCommit<TEntity> =
  | { kind: 'return'; onApply: (value: TEntity) => void | Promise<void> }
  | { kind: 'repository'; persist: (value: TEntity, context: DetailsSaveContext) =>
      Promise<BsEntitySaveResult<TEntity>> | BsEntitySaveResult<TEntity> };

export interface BsEntityBinding<TEntity, TFields extends object> {
  sections: readonly DetailsSection<TFields>[];
  /** Optional entity-specific identity; defaults to record.id for existing modules. */
  getRecordId?: (record: TEntity) => string | number;
  fieldAdapters?: BsFormFieldAdapters<TFields>;
  idPrefix?: string;
  getFields: (record: TEntity) => TFields;
  withFields: (record: TEntity, fields: TFields) => TEntity;
}

/** Create returns a request; edit returns an entity. No fabricated persisted ID. */
export type BsEntityCreateCommit<TCreate, TEntity> =
  | { kind: 'return'; onApply: (request: TCreate) => void | Promise<void> }
  | { kind: 'repository'; create: (request: TCreate) =>
      Promise<BsEntitySaveResult<TEntity>> | BsEntitySaveResult<TEntity> };
