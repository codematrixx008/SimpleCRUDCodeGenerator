import { ROLE_FORM_SCHEMA } from '../config/role.schema';
import {
  BsCheckboxControl,
  BsInputControl,
  BsFieldScope,
  BsSectionForm,
  BsPageColumns,
  BsPageColumn,
  useBsMessages,
} from 'my-bs-controls';

export function RoleDetailForm({ disabled = false }: { disabled?: boolean } = {}) {
  const t = useBsMessages();
  return (
    <BsFieldScope
      schema={ROLE_FORM_SCHEMA}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('Role', 'Role')}
            sectionId="role-detail"
            appSectionId={220201}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsInputControl fieldName="code" disabled={disabled} />
                <BsInputControl fieldName="name" disabled={disabled} />
                <BsInputControl fieldName="description" disabled={disabled} />
                <BsCheckboxControl fieldName="isActive" disabled={disabled} />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
