import { COUNTRY_FORM_SCHEMA } from '../config/country.schema';
import { getSectionMetadata } from '../../../app/metadata/applicationMetadata';
import {
  BsCheckboxControl,
  BsInputControl,
  BsFieldScope,
  BsSectionForm,
  BsPageColumns,
  BsPageColumn,
  useBsMessages,
} from 'my-bs-controls';

export function CountryDetailForm() {
  const t = useBsMessages();
  return (
    <BsFieldScope
      schema={COUNTRY_FORM_SCHEMA}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('Country', 'Country')}
            sectionId="country-detail"
            {...getSectionMetadata('country-detail')}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsInputControl fieldName="isoCode" />
            <BsInputControl fieldName="name" />

            <BsCheckboxControl fieldName="isActive" />
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
