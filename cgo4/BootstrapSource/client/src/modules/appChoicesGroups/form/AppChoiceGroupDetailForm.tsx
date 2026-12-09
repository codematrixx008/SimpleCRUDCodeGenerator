import { APP_CHOICE_GROUP_FORM_SCHEMA } from '../config/appChoiceGroup.schema';
import {
  BsSectionForm,
  BsInputControl,
  BsTextAreaControl,
  BsCheckboxControl,
  BsFieldScope,
  BsPageColumns,
  BsPageColumn,
  useBsMessages,
} from 'my-bs-controls';
import type { useAppChoiceGroupDetailPage } from '../hooks/useAppChoiceGroupDetailPage';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { UnavailableOwnerSectionGrid } from '../../../framework/gridById/UnavailableOwnerSectionGrid';
import { AppChoiceGroupChoicesSection as GroupChoicesHost } from '../sections/AppChoiceGroupChoicesSection';

/** Full group form: every field and action is visible in this single TSX file. */
export function AppChoiceGroupDetailForm({
  form,
}: {
  form: ReturnType<typeof useAppChoiceGroupDetailPage>;
}) {
  const uiText = useBsMessages();
  if (form.loading)
    return <p role="status">{uiText('LoadingChoiceGroup', 'Loading Choice Group...')}</p>;

  const blocked = form.saving;
  return (
    <>
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            appSectionId={150201}
            sectionId="app-choice-group-detail"
            title={uiText('AppChoiceGroupDetail', 'App Choice Group Detail')}
            bodyClassName="app-section-fields"
            collapsible
            defaultOpen
            keepMounted
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsFieldScope
                  schema={APP_CHOICE_GROUP_FORM_SCHEMA}
                  form={{ form: form.validation, idPrefix: 'appChoiceGroup' }}
                >
                  <BsInputControl
                    fieldName="groupKey"
                    disabled={blocked || !form.creating}
                  />
                  <BsInputControl fieldName="groupName" disabled={blocked} />
                  <BsTextAreaControl fieldName="notes" disabled={blocked} />
                  <BsCheckboxControl fieldName="isActive" disabled={blocked} />
                </BsFieldScope>
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
          {form.message && <p role="status">{form.message}</p>}
        </BsPageColumn>
        <BsPageColumn xl={6}>
          {form.savedOwnerId !== null ? (
            <GroupChoicesHost
              appSectionId={150202}
              key={form.savedOwnerId}
              groupId={form.savedOwnerId}
              groupName={form.values.groupName}
            />
          ) : (
            <UnavailableOwnerSectionGrid
              appSectionId={150202}
              gridId={APPLICATION_GRID_IDS.groupChoices}
              sectionId="group-choices"
              title={`${form.values.groupName || ''} ${uiText('Choices', 'Choices')}`.trim()}
              message={form.creating ? uiText('SaveAppChoiceGroupFirst', 'Save App Choice Group first.') : uiText('OwnerUnavailable', 'Owner unavailable.')}
            />
          )}
        </BsPageColumn>
      </BsPageColumns>
    </>
  );
}
