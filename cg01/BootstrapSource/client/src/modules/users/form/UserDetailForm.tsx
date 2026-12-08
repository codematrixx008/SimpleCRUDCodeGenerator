import { USER_FORM_SCHEMA } from '../config/user.schema';
import {
  BsCheckboxControl,
  BsNumberInputControl,
  BsDateTimeInputControl,
  BsInputControl,
  BsFieldScope,
  BsSectionForm,
  BsPageColumns,
  BsPageColumn,
  useBsMessages,
} from 'my-bs-controls';

export function UserDetailForm() {
  const t = useBsMessages();
  return (
    <BsFieldScope
      schema={USER_FORM_SCHEMA}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('User', 'User')}
            sectionId="user-detail"
            appSectionId={210201}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsNumberInputControl fieldName="id" />
                <BsInputControl fieldName="userCode" />
                <BsInputControl fieldName="displayName" />
                <BsInputControl fieldName="email" />
                <BsCheckboxControl fieldName="isActive" />
                <BsDateTimeInputControl fieldName="activatedUtc" />
                <BsDateTimeInputControl fieldName="createdUtc" />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
