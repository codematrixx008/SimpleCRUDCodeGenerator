import { useBsMessages } from 'my-bs-controls';
import {
  BsSectionForm,
  BsFieldScope,
  BsPageColumns,
  BsPageColumn,
  BsInputControl,
  BsComboboxControl,
  BsCheckboxControl,
} from 'my-bs-controls';
import { PHONE_FORM_SCHEMA } from '../config/phone.schema';
/** Inline developer-readable controls. Embedded section uses the same business model/API. */
export function PhoneDetailForm({
  readOnly = false,
  employeeReadOnly = false,
}: {
  readOnly?: boolean;
  employeeReadOnly?: boolean;
}) {
  const uiText = useBsMessages();
  return (
    <BsFieldScope
      schema={PHONE_FORM_SCHEMA}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={uiText('PhoneDetail', 'Phone Detail')}
            sectionId="phone-detail"
            appSectionId={120201}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsComboboxControl
                  fieldName="employeeId"
                  disabled={readOnly || employeeReadOnly}
                />
                <BsComboboxControl
                  fieldName="phoneType"
                  disabled={readOnly}
                />
                <BsInputControl fieldName="fullPhone" readOnly={readOnly} />
                <BsCheckboxControl fieldName="dial" disabled={readOnly} />
                <BsInputControl fieldName="remarks" readOnly={readOnly} />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
