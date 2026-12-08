import { useBsMessages } from 'my-bs-controls';
import { useBsFormFieldWriter } from 'my-bs-controls/forms';
import {
  BsSectionForm,
  BsFieldScope,
  BsPageColumns,
  BsPageColumn,
  BsComboboxControl,
  BsTextAreaControl,
  BsCheckboxControl,
} from 'my-bs-controls';
import { ADDRESS_FORM_SCHEMA } from '../config/address.schema';
import { useAddressChoices } from '../hooks/useAddressDetailPage';
import type { AddressFormValues } from '../model/AddressModel';
/** All field controls remain explicit in this single developer-readable file. */
export function AddressDetailForm({
  values,
  readOnly = false,
  ownerReadOnly = false,
}: {
  values: AddressFormValues;
  readOnly?: boolean;
  ownerReadOnly?: boolean;
}) {
  const uiText = useBsMessages();
  const writeField = useBsFormFieldWriter();
  const { typeOptions, ownerOptions, error } = useAddressChoices(values.entityTypeId);
  return (
    <BsFieldScope
      schema={ADDRESS_FORM_SCHEMA}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={uiText('AddressDetail', 'Address Detail')}
            sectionId="address-detail"
            appSectionId={130201}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsComboboxControl
                  fieldName="entityTypeId"
                  options={typeOptions}
                  disabled={readOnly || ownerReadOnly}
                  onChange={(next) => {
                    if (next !== values.entityTypeId) writeField('entityId', '');
                  }}
                />
                <BsComboboxControl
                  fieldName="entityId"
                  options={ownerOptions}
                  disabled={readOnly || ownerReadOnly || !values.entityTypeId}
                />
                <BsComboboxControl
                  fieldName="addressType"
                  disabled={readOnly}
                />
                <BsTextAreaControl fieldName="completeAddress" readOnly={readOnly} />
                <BsCheckboxControl fieldName="map" disabled={readOnly} />
                {error && <p role="alert">{error}</p>}
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
