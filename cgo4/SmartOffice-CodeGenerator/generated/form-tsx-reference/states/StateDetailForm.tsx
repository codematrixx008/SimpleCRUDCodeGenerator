import { STATE_FORM_SCHEMA } from "../config/state.schema";
import { BsCheckboxControl, BsDropdownControl, BsFieldScope, BsInputControl, BsPageColumn, BsPageColumns, BsSectionForm, useBsMessages } from 'my-bs-controls';
import { getSectionMetadata } from '../../../app/metadata/applicationMetadata';

export function StateDetailForm() {
  const t = useBsMessages();
  return (
    <BsFieldScope schema={STATE_FORM_SCHEMA} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t("State", "State")}
            sectionId={"state-detail"}
            {...getSectionMetadata("state-detail")}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsInputControl fieldName={"code"} />
            <BsInputControl fieldName={"name"} />
            <BsDropdownControl fieldName={"countryId"} />
            <BsCheckboxControl fieldName={"isActive"} />
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
