import { BsDropdownControl } from 'my-bs-controls';
import { CITY_FORM_SCHEMA } from '../config/city.schema';
import {
  BsCheckboxControl,
  BsInputControl,
  BsFieldScope,
  BsSectionForm,
  BsPageColumns,
  BsPageColumn,
  useBsMessages,
} from 'my-bs-controls';
export function CityDetailForm({ disabled = false, lockParent = false }: { disabled?: boolean; lockParent?: boolean } = {}) {
  const t = useBsMessages();

  return (
    <BsFieldScope
      schema={CITY_FORM_SCHEMA}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('City', 'City')}
            sectionId="city-detail"
            appSectionId={190201}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsInputControl fieldName="code" disabled={disabled} />
                <BsInputControl fieldName="name" disabled={disabled} />
                <BsDropdownControl fieldName="stateId" disabled={disabled || lockParent} />
                <BsCheckboxControl fieldName="isActive" disabled={disabled} />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
