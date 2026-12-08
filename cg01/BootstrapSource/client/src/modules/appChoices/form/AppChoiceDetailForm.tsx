import { APP_CHOICE_FORM_SCHEMA } from '../config/appChoice.schema';
import { AppChoiceTranslationEditor } from './AppChoiceTranslationEditor';
import { accountLocalizationEnabled } from '../../../app/i18n/localizationAccountApi';
import {
  BsSectionForm,
  BsInputControl,
  BsTextAreaControl,
  BsCheckboxControl,
  BsFieldScope,
  BsPageColumns,
  BsPageColumn,
  BsComboboxControl,
  useBsMessages,
} from 'my-bs-controls';
import type { useAppChoiceDetailPage } from '../hooks/useAppChoiceDetailPage';

/** Full master form. The compact three-dot editor remains a separate UI. */
export function AppChoiceDetailForm({ form }: { form: ReturnType<typeof useAppChoiceDetailPage> }) {
  const uiText = useBsMessages();

  if (form.loading) {
    return <p role="status">{uiText('LoadingAppChoice', 'Loading App Choice...')}</p>;
  }

  const blocked = form.saving;
  return (
    <>
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            appSectionId={140201}
            sectionId="app-choice-detail"
            title={uiText('AppChoiceDetail', 'App Choice Detail')}
            bodyClassName="app-section-fields"
            collapsible
            defaultOpen
            keepMounted
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsFieldScope
                  schema={APP_CHOICE_FORM_SCHEMA}
                  form={{ form: form.validation, idPrefix: 'appChoice' }}
                >
                  <BsComboboxControl
                    fieldName="groupId"
                    disabled={blocked || !form.creating}
                    options={form.groups
                      .filter((group) => group.isActive || group.id === form.values.groupId)
                      .map((group) => ({ value: String(group.id), label: group.groupName }))}
                  />
                  <BsInputControl
                    fieldName="choiceCode"
                    disabled={blocked || !form.creating}
                  />
                  <BsInputControl fieldName="choiceName" disabled={blocked} />
                  <BsTextAreaControl fieldName="notes" disabled={blocked} />
                  <BsCheckboxControl fieldName="isActive" disabled={blocked} />
                </BsFieldScope>
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
          {form.message && <p role="status">{form.message}</p>}
        </BsPageColumn>
        {accountLocalizationEnabled && (
          <BsPageColumn xl={6}>
            <AppChoiceTranslationEditor key={form.savedOwnerId ?? 'unavailable'} id={form.savedOwnerId} />
          </BsPageColumn>
        )}
      </BsPageColumns>
    </>
  );
}
