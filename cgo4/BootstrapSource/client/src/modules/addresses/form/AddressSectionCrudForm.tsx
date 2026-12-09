import {
  BsButtonControl,
  BsInputControl,
  BsComboboxControl,
  BsTextAreaControl,
  BsCheckboxControl,
  BsFieldScope,
  useBsMessages,
} from 'my-bs-controls';
import { ADDRESS_FORM_SCHEMA } from '../config/address.schema';
import { useAddressSectionCrudForm } from '../hooks/useAddressSectionCrudForm';
import type { AddressCrudSessionProps } from '../hooks/useAddressSectionCrudForm';

/** Public typed contract for a developer-provided FormComponent. */
export type AddressSectionCrudFormProps = AddressCrudSessionProps;

/** Complete independent Address editor: fields AND actions live in one TSX file. */
export function AddressSectionCrudForm(props: AddressSectionCrudFormProps) {
  const uiText = useBsMessages();
  const form = useAddressSectionCrudForm(props);
  const blocked = form.saving || form.loading || !form.loaded;
  return (
    <div className="bs-address-crud-form" aria-busy={form.loading || form.saving}>
      <div className="bs-address-crud-heading">
        <strong>{form.mode === 'add' ? uiText('NewPostalAddress', 'New Postal Address') : uiText('EditPostalAddress', 'Edit Postal Address')}</strong>
      </div>
      <div className="bs-address-owner">
        <span className="bs-address-owner-label">{props.owner?.ownerTypeName || uiText('Owner', 'Owner')}:</span>
        <span className="bs-address-owner-name">
          {props.owner?.displayName?.trim() || (props.owner ? uiText('NameUnavailable', 'Name unavailable') : '')}
        </span>
      </div>
      {form.loading ? (
        <p className="bs-address-load-state" role="status">
          {uiText('LoadingAddress', 'Loading Address...')}
        </p>
      ) : form.loadError ? (
        <div className="bs-address-load-state">
          <p role="alert" className="bs-address-error">
            {form.message}
          </p>
          <BsButtonControl type="button" variant="secondary" onClick={form.retry}>
            {uiText('RetryLoad', 'Retry load')}
          </BsButtonControl>
        </div>
      ) : (
        <BsFieldScope
          schema={ADDRESS_FORM_SCHEMA}
          controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
          form={{ form: form.validation, idPrefix: 'address-section' }}
        >
          <div className="bs-address-fields app-section-fields">
            <BsInputControl
              fieldName="addressId"
              controlType="ROV"
              label={uiText('AddressId', 'Address ID')}
              validationRegistration="presentation"
              value={form.recordId ?? ''}
              readOnly
            />
            <BsComboboxControl
              fieldName="addressType"
             
              disabled={blocked}
            />

            <BsTextAreaControl
              fieldName="completeAddress"
             
              disabled={blocked}
            />

            <BsCheckboxControl fieldName="map" disabled={blocked} />
          </div>
        </BsFieldScope>
      )}
      {form.message && !form.loadError && (
        <p role="alert" className="bs-address-error">
          {form.message}
        </p>
      )}
      {(form.errors.entityId || form.errors.entityTypeId || form.errors.addressId) && (
        <p role="alert" className="bs-address-error">
          {form.errors.entityId || form.errors.entityTypeId || form.errors.addressId}
        </p>
      )}
      <div className="bs-address-crud-actions">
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
          {form.saving ? 'Saving...' : form.mode === 'add' ? 'Save Address' : 'Update Address'}
        </BsButtonControl>
      </div>
    </div>
  );
}
