import { BsCheckboxControl, BsFieldScope, BsInputControl, BsNumberInputControl, BsDateTimeInputControl, BsPageColumn, BsPageColumns, BsSectionForm, useBsMessages } from 'my-bs-controls';
import { USER_CREATE_SCHEMA } from '../config/userCreate.schema';

export function UserCreateForm() {
  const t = useBsMessages();
  return (
    <BsFieldScope schema={USER_CREATE_SCHEMA} controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm title={t('User', 'User')} sectionId="user-detail" appSectionId={210201} bodyClassName="app-section-fields" collapsible defaultOpen keepMounted>
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsNumberInputControl fieldName="id" label={t('UserId', 'User ID')} value="" precision={0} validationRegistration="presentation" readOnly />
                <BsInputControl fieldName="userCode" />
                <BsInputControl fieldName="displayName" />
                <BsInputControl fieldName="email" />
                <BsCheckboxControl fieldName="isActive" />
                <BsDateTimeInputControl fieldName="activatedUtc" label={t('ActivatedUtc', 'Activated At')} value="" validationRegistration="presentation" readOnly />
                <BsDateTimeInputControl fieldName="createdUtc" label={t('CreatedUtc', 'Created At')} value="" validationRegistration="presentation" readOnly />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
