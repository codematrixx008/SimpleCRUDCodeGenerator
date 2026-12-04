import languages from '../../../app/i18n/languages.json';
import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { AppChoiceWrite } from '../model/AppChoiceModel';

export const APP_CHOICE_FORM_SCHEMA: readonly SchemaFormFieldInput<AppChoiceWrite>[] = [
  {
    ColumnName: 'groupId', TableId: 8350, ColumnId: 83506, PhysicalColumnName: 'GroupId', PlaceholderKey: 'SelectAGroup', Placeholder: 'Select a group',
    ColumnHeader: 'Choice Group',
    LabelKey: 'ChoiceGroup',
    ControlType: 'CMB',
    IsRequired: true,
  },
  {
    ColumnName: 'choiceCode', TableId: 8350, ColumnId: 83502, PhysicalColumnName: 'ChoiceCode',
    ColumnHeader: 'Choice Code',
    LabelKey: 'ChoiceCode',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 100,
  },
  {
    ColumnName: 'choiceName', TableId: 8350, ColumnId: 83503, PhysicalColumnName: 'ChoiceName',
    ColumnHeader: 'Choice Name',
    LabelKey: 'ChoiceName',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 200,
  },
  {
    ColumnName: 'notes', TableId: 8350, ColumnId: 83505, PhysicalColumnName: 'Notes', Rows: 3,
    ColumnHeader: 'Notes',
    LabelKey: 'Notes',
    ControlType: 'TXA',
    Length: 500,
  },
  {
    ColumnName: 'isActive', TableId: 8350, ColumnId: 83504, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Active',
    LabelKey: 'Active',
    ControlType: 'CHK',
  },
];

export const APP_CHOICE_FORM_FIELDS =
  schemaToFieldDefinitions<AppChoiceWrite>(APP_CHOICE_FORM_SCHEMA);
export const APP_CHOICE_NAME_FIELD = APP_CHOICE_FORM_FIELDS.find(
  (field) => field.field === 'choiceName',
);

interface ChoiceTranslationValues {
  language: string;
  displayLabel: string;
}
export const CHOICE_TRANSLATION_SCHEMA: readonly SchemaFormFieldInput<ChoiceTranslationValues>[] = [
  {
    ColumnName: 'language', TableId: 8610, ColumnId: 86103, PhysicalColumnName: 'LanguageCode', Options: Object.entries(languages).map(([Value, Label]) => ({ Value, Label })),
    ColumnHeader: 'Language code',
    LabelKey: 'LanguageCode',
    ControlType: 'CMB',
    IsRequired: true,
  },
  {
    ColumnName: 'displayLabel', TableId: 8610, ColumnId: 86104, PhysicalColumnName: 'DisplayLabel',
    ColumnHeader: 'Translated label',
    LabelKey: 'TranslatedLabel',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 200,
  },
];
export const CHOICE_TRANSLATION_FIELDS = schemaToFieldDefinitions(CHOICE_TRANSLATION_SCHEMA);
