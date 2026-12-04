import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { useState } from 'react';
import {
  BsButtonControl,
  BsSectionForm,
  BsComboboxControl,
  BsInputControl,
  BsFieldScope,
  useBsForm,
  useBsMessages,
} from 'my-bs-controls';
import { CHOICE_TRANSLATION_FIELDS, CHOICE_TRANSLATION_SCHEMA } from '../config/appChoice.schema';
import { localizationRequest } from '../../../app/i18n/localizationAccountApi';
import { AppChoiceService } from '../data/appChoice.service';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';

export function AppChoiceTranslationEditor({ id }: { id: number | null }) {
  const translate = useBsMessages();
  const choices = useAppChoices();
  const available = id !== null && Number.isSafeInteger(id) && id > 0;
  const labels = available ? choices.appChoices.find((choice) => choice.id === String(id))?.labels : undefined;
  const [language, setLanguage] = useState<string>('hi');
  const [draft, setDraft] = useState<string>();
  const feedback = useOperationFeedback();
  const [saving, setSaving] = useState(false);
  const values = { language, displayLabel: draft ?? labels?.[language] ?? '' };
  const validation = useBsForm({
    values,
    fields: CHOICE_TRANSLATION_FIELDS,
    recordKey: (id ?? 'unavailable') + ':' + language,
    onFieldChange: (field, value) => {
      if (!available) return;
      if (field === 'language') {
        setLanguage(String(value));
        setDraft(undefined);
      }
      if (field === 'displayLabel') setDraft(String(value));
    },
  });

  async function write(remove: boolean) {
    if (
      id === null || !available || saving ||
      (!remove &&
        !validation.validateFields(
          CHOICE_TRANSLATION_FIELDS.map((field) => field.field),
          true,
        ).isValid)
    )
      return;
    setSaving(true);
    try {
      const group = await AppChoiceService.get(id).then(row => row.groupId).catch(() => undefined);
      await localizationRequest(
        '/app-choices/' + id + '/translations/' + encodeURIComponent(language),
        {
          method: remove ? 'DELETE' : 'PUT',
          ...(remove ? {} : { body: JSON.stringify({ displayLabel: values.displayLabel }) }),
        },
      );
      if (group) await choices.refreshGroup(group, true); else await choices.refreshChoices();
      setDraft(undefined);
      feedback.success();
    } catch (error) {
      feedback.failed(error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <BsSectionForm title={translate('ManageTranslatedLabels', 'Manage translated labels')}
      bodyClassName="app-section-fields" defaultOpen collapsible keepMounted>
      {!available && <p role="status">{translate('SaveAppChoiceFirst', 'Save App Choice first.')}</p>}
      <div className="app-section-fields">
        <BsFieldScope
          schema={CHOICE_TRANSLATION_SCHEMA}
          form={{ form: validation, idPrefix: 'choice-translation' }}
        >
          <BsComboboxControl
            fieldName="language"
            disabled={!available || saving}
          />
          <BsInputControl fieldName="displayLabel" disabled={!available || saving} />
        </BsFieldScope>
      </div>
      <BsButtonControl variant="primary" type="button" disabled={!available || saving || !draft?.trim()} onClick={() => void write(false)}>
        {translate('Save', 'Save')}
      </BsButtonControl>
      <BsButtonControl variant="secondary"
        type="button"
        disabled={!available || saving || !labels?.[language]}
        onClick={() => void write(true)}
      >
        {translate('RemoveTranslation', 'Remove translation')}
      </BsButtonControl>
    </BsSectionForm>
  );
}
