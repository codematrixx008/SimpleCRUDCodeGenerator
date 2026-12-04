import {
  BsButtonControl,
  BsComboboxControl,
  BsInputControl,
  BsCheckboxControl,
  BsFieldScope,
  useBsMessages,
} from 'my-bs-controls';
import { PHONE_FORM_SCHEMA } from '../config/phone.schema';
import { usePhoneSectionCrudForm } from '../hooks/usePhoneSectionCrudForm';
import type { PhoneCrudSessionProps } from '../hooks/usePhoneSectionCrudForm';

/** Public typed contract for a developer-provided FormComponent; no per-module types file. */
export type PhoneSectionCrudFormProps = PhoneCrudSessionProps;

/** Complete Phone editor: every field and its Save/Cancel actions are visible here.
 * The host decides whether this is displayed inline, in a dialog, or on a page.
 */
export function PhoneSectionCrudForm(props: PhoneSectionCrudFormProps) {
  const uiText = useBsMessages();
  const form = usePhoneSectionCrudForm(props);
  const blocked = form.saving || form.loading || !form.loaded;
  return (
    <div className="bs-phone-crud-form" aria-busy={form.loading || form.saving}>
      <div className="bs-phone-crud-heading">
        <strong>{form.mode === 'add' ? uiText('NewPhoneNumber', 'New Phone Number') : uiText('EditPhoneNumber', 'Edit Phone Number')}</strong>
      </div>
      {props.owner && (
        <div className="bs-phone-owner">
          <span className="bs-phone-owner-label">{uiText('EmployeeOwnerLabel', 'Employee:')}</span>
          <span className="bs-phone-owner-name">
            {props.owner.displayName?.trim() || uiText('NameUnavailable', 'Name unavailable')}
          </span>
        </div>
      )}
      {form.loading ? (
        <p className="bs-phone-load-state" role="status">
          {uiText('LoadingPhone', 'Loading Phone...')}
        </p>
      ) : form.loadError ? (
        <div className="bs-phone-load-state">
          <p className="bs-phone-error" role="alert">
            {form.message}
          </p>
          <BsButtonControl type="button" variant="secondary" onClick={form.retry}>
            {uiText('RetryLoad', 'Retry load')}
          </BsButtonControl>
        </div>
      ) : (
        <BsFieldScope
          schema={PHONE_FORM_SCHEMA}
          controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
          form={{ form: form.validation, idPrefix: 'phone-section' }}
        >
          <div className="bs-phone-fields app-section-fields">
            <BsInputControl
              fieldName="phoneId"
              controlType="ROV"
              label={uiText('PhoneId', 'Phone ID')}
              validationRegistration="presentation"
              value={form.recordId ?? ''}
              readOnly
            />
            <BsComboboxControl
              fieldName="phoneType"
             
              disabled={blocked}
            />
            <BsInputControl fieldName="fullPhone" disabled={blocked} />
            <BsCheckboxControl fieldName="dial" disabled={blocked} />
            <BsInputControl fieldName="remarks" disabled={blocked} />
          </div>
        </BsFieldScope>
      )}
      {form.message && !form.loadError && (
        <p role="alert" className="bs-phone-error">
          {form.message}
        </p>
      )}
      {form.errors.employeeId && (
        <p role="alert" className="bs-phone-error">
          {form.errors.employeeId}
        </p>
      )}
      <div className="bs-phone-crud-actions">
        <BsButtonControl type="button" variant="secondary" disabled={form.saving} onClick={form.cancel}>
          {uiText('Cancel', 'Cancel')}
        </BsButtonControl>
        <BsButtonControl
          variant="primary"
          type="button"
          disabled={blocked}
          onClick={() => {
            void form.save();
          }}
        >
          {form.saving ? 'Saving...' : form.mode === 'add' ? 'Save Phone' : 'Update Phone'}
        </BsButtonControl>
      </div>
    </div>
  );
}
