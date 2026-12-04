import { CITY_FORM_SCHEMA } from "../config/city.schema";
import { BsCheckboxControl, BsDropdownControl, BsFieldScope, BsInputControl, BsPageColumn, BsPageColumns, BsSectionForm, useBsMessages } from 'my-bs-controls';
import { getSectionMetadata } from '../../../app/metadata/applicationMetadata';

export function CityDetailForm() {
  const t = useBsMessages();
  return (
    <BsFieldScope schema={CITY_FORM_SCHEMA} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t("City", "City")}
            sectionId={"city-detail"}
            {...getSectionMetadata("city-detail")}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsInputControl fieldName={"code"} />
            <BsInputControl fieldName={"name"} />
            <BsDropdownControl fieldName={"stateId"} />
            <BsCheckboxControl fieldName={"isActive"} />
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
