import { BsDropdownControl } from 'my-bs-controls';
import { STATE_FORM_SCHEMA } from '../config/state.schema';
import {
  BsCheckboxControl,
  BsInputControl,
  BsFieldScope,
  BsSectionForm,
  BsPageColumns,
  BsPageColumn,
  useBsMessages,
} from 'my-bs-controls';
export function StateDetailForm({ disabled = false, lockParent = false }: { disabled?: boolean; lockParent?: boolean } = {}) {
  const t = useBsMessages();

  return (
    <BsFieldScope
      schema={STATE_FORM_SCHEMA}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('State', 'State')}
            sectionId="state-detail"
            appSectionId={180201}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsInputControl fieldName="code" disabled={disabled} />
                <BsInputControl fieldName="name" disabled={disabled} />
                <BsDropdownControl fieldName="countryId" disabled={disabled || lockParent} />
                <BsCheckboxControl fieldName="isActive" disabled={disabled} />
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
