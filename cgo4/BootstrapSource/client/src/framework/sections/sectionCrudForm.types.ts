/** One type-only contract for independent module-owned section CRUD forms.
 * The host chooses presentation and initial source; the form owns its CRUD session.
 * Generic parameters describe the module's values, persisted record and record ID.
 */
export type SectionCrudSource<TValues, TId = string> =
  | { kind: 'id'; id: TId }
  | { kind: 'values'; mode: 'add'; values: TValues }
  | { kind: 'values'; mode: 'edit'; id: TId; values: TValues };

export type SectionCrudEditorMode = 'popup' | 'inline' | 'inline-outside';

export interface SectionCrudFormState {
  isDirty: boolean;
  isLoading: boolean;
  isSaving: boolean;
  hasError: boolean;
}

export interface SectionCrudSavedEvent<TRecord, TId = string> {
  operation: 'created' | 'updated';
  id: TId;
  record: TRecord;
}

export interface SectionCrudFormProps<TValues, TRecord, TId = string> {
  source: SectionCrudSource<TValues, TId>;
  onSaved?: (event: SectionCrudSavedEvent<TRecord, TId>) => void;
  onCancelled?: () => void;
  onStateChange?: (state: SectionCrudFormState) => void;
}
