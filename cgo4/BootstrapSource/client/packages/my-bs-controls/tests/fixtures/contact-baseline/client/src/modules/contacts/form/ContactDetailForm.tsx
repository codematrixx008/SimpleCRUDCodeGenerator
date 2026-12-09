// #region 01 - Imports
import { useMemo, useState } from 'react';
import { List } from 'lucide-react';
import {
  GcSectionForm,
  BsTabControl,
  BsTabPage,
  GcFieldScope,
  BsInputControl,
  BsComboboxControl,
  BsDateInputControl,
  BsNumberInputControl,
  BsCheckboxControl,
  BsRichTextEditor,
  type BsRichTextEditorProps,
  GcPageColumns,
  GcPageColumn,
} from 'my-bs-controls';
import { canRenderField, useBsFormFieldWriter } from 'my-bs-controls/forms';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
import { getContactFormField, CONTACT_CHOICE_GROUPS, CONTACT_FORM_SCHEMA } from '../config/contact.schema';
import type { ContactCreateRequest } from '../model/ContactModel';
import { CustomerLookup } from '../../customers/lookup/CustomerLookup';
import { InventoryGroupLookup } from '../../inventoryGroups/lookup/InventoryGroupLookup';
import { InventoryLookup } from '../../inventory/lookup/InventoryLookup';
import { PhoneNumbersSection } from '../../phoneNumbers/sections/PhoneNumbersSection';
import { PostalAddressesSection } from '../../addresses/sections/PostalAddressesSection';
import { ContactDemoFieldsSection } from './ContactDemoFieldsSection';
// #endregion

/** Complete Contact layout: inline fields, related grids and Notes. Parent owns Save. */
export function ContactDetailForm({
  readOnly = false,
  selectedValues,
  updateValues,
  contactId,
  contactName,
  tabLeaveValidation,
}: {
  readOnly?: boolean;
  selectedValues?: Partial<ContactCreateRequest>;
  updateValues: (update: (current: ContactCreateRequest) => Partial<ContactCreateRequest>) => void;
  /** Related grids only exist for a persisted Contact; they retain their own CRUD. */
  contactId?: string;
  contactName?: string;
  /** Optional per-page leave guards; omitted pages allow switching without validation. */
  tabLeaveValidation?: Partial<Record<'kyc' | 'demo', () => boolean | Promise<boolean>>>;
}) {
  // RichText testing knobs. Change these INITIAL state values in this file to compare
  // compact / standard / advanced, top / bottom toolbar, visible actions, etc.
  // Keeping them local to Contact avoids changing shared editor defaults globally.
  const [notesEditorSettings] = useState<Pick<BsRichTextEditorProps,
    'mode' | 'toolbarPosition' | 'toolbar' | 'features' | 'showStatusBar' |
    'showBubbleToolbar' | 'showContextMenu' | 'minHeight' | 'maxHeight'>>(() => ({
    mode: 'standard',                      // 'compact' | 'standard' | 'advanced'
    toolbarPosition: 'top',                // 'top' | 'bottom'
    toolbar: undefined,                   // undefined = editor's built-in mode toolbar;
    // Example of explicit TOP actions; uncomment this and change actions/rows to test:
    // toolbar: [['undo', 'redo', 'block', 'font', 'size'],
    //           ['bold', 'italic', 'underline', 'strike', 'link', 'bulletList', 'orderedList'],
    //           ['color', 'highlight', 'alignment', 'table', 'find', 'source', 'fullscreen']],
    features: { image: false },           // No Contact image-upload endpoint configured
    showStatusBar: true,
    showBubbleToolbar: false,
    showContextMenu: false,
    minHeight: 180,
    maxHeight: 500,
  }));

  // #region 02 - Page Field Dependencies
  const inventoryGroupId = selectedValues?.inventoryGroupId ?? null;
  const choices = useAppChoices();
  const writeChoice = useBsFormFieldWriter();
  const field = (key: keyof ContactCreateRequest) => getContactFormField(key);
  const disabled = (key: keyof ContactCreateRequest) =>
    readOnly ||
    field(key).IsDisabled === true ||
    field(key).IsEnabled === false ||
    field(key).IsReadOnly === true;

  const scopedSchema = useMemo(
    () => CONTACT_FORM_SCHEMA.map(entry =>
      readOnly || entry.IsReadOnly === true
        ? { ...entry, IsDisabled: true, IsReadOnly: true }
        : entry,
    ),
    [readOnly],
  );

  const choiceOptions = (key: keyof typeof CONTACT_CHOICE_GROUPS) =>
    choices.options(CONTACT_CHOICE_GROUPS[key], String(selectedValues?.[key] ?? ''));

  const manage = (key: keyof typeof CONTACT_CHOICE_GROUPS) => (
    <button
      type="button"
      aria-label={`Manage ${field(key).ColumnHeader} choices`}
      title={`Manage ${field(key).ColumnHeader} choices`}
      disabled={disabled(key)}
      onClick={event => choices.manageChoices({
        groupKey: CONTACT_CHOICE_GROUPS[key],
        currentValue: String(selectedValues?.[key] ?? ''),
        onSelected: name => { writeChoice(key, name); },
        returnFocus: event.currentTarget,
      })}
    >
      <List size={13} strokeWidth={1.8} aria-hidden="true" />
    </button>
  );

  // Legacy choice lists are form-local, unlike the 8 application-managed AppChoices groups.
  // Preserve any historical saved value not included in the original dropdown candidates.
  const legacyOptions = (key: keyof ContactCreateRequest) => {
    const candidates = [...(field(key).Options ?? [])];
    const saved = String(selectedValues?.[key] ?? '');
    if (saved && !candidates.includes(saved)) candidates.push(saved);
    return candidates.map(value => ({ value, label: value }));
  };
  // #endregion

  // #region 03 - Personal Information Form Layout
  return (
    <GcFieldScope schema={scopedSchema}>
      <GcPageColumns layout="grid" gap="5px" className="contact-detail-body">
        <GcPageColumn span={12} xl={6}>
          <GcSectionForm title="Personal Information" sectionId="personal-information" collapsible defaultOpen keepMounted>
            <GcFieldScope controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
              <GcPageColumns layout="grid" gap="0" className="app-personal-layout">
                <GcPageColumn span={12} md={6} className="personal-left">
                  {canRenderField(field('lastName')) && (
                    <BsInputControl fieldName="lastName" clearable />
                  )}
                  {canRenderField(field('firstName')) && (
                    <BsInputControl fieldName="firstName" clearable />
                  )}
                  {canRenderField(field('greeting')) && (
                    <BsInputControl fieldName="greeting" clearable />
                  )}
                  {canRenderField(field('type')) && (
                    <BsComboboxControl
                      fieldName="type"
                      options={choiceOptions('type')}
                      clearable
                      trailingAction={manage('type')}
                    />
                  )}
                  {canRenderField(field('subType')) && (
                    <BsComboboxControl
                      fieldName="subType"
                      options={choiceOptions('subType')}
                      clearable
                      trailingAction={manage('subType')}
                    />
                  )}
                  {canRenderField(field('source')) && (
                    <BsComboboxControl
                      fieldName="source"
                      options={choiceOptions('source')}
                      clearable
                      trailingAction={manage('source')}
                    />
                  )}
                  {canRenderField(field('subSource')) && (
                    <BsComboboxControl
                      fieldName="subSource"
                      options={choiceOptions('subSource')}
                      clearable
                      trailingAction={manage('subSource')}
                    />
                  )}
                  {canRenderField(field('birthDate')) && (
                    <BsDateInputControl
                      fieldName="birthDate"
                      clearable
                      showCalendarIcon
                    />
                  )}
                  {canRenderField(field('maritalStatus')) && (
                    <BsComboboxControl
                      fieldName="maritalStatus"
                      options={choiceOptions('maritalStatus')}
                      clearable
                      trailingAction={manage('maritalStatus')}
                    />
                  )}
                  {canRenderField(field('ssn')) && (
                    <BsInputControl fieldName="ssn" clearable />
                  )}
                  {canRenderField(field('primaryAdvisor')) && (
                    <BsInputControl fieldName="primaryAdvisor" clearable />
                  )}
                </GcPageColumn>
                <GcPageColumn span={12} md={6} className="personal-right">
                  {canRenderField(field('suffix')) && (
                    <BsComboboxControl
                      fieldName="suffix"
                      options={choiceOptions('suffix')}
                      clearable
                      trailingAction={manage('suffix')}
                    />
                  )}
                  {canRenderField(field('middle')) && (
                    <BsInputControl fieldName="middle" clearable />
                  )}
                  {canRenderField(field('title')) && (
                    <BsComboboxControl
                      fieldName="title"
                      options={choiceOptions('title')}
                      clearable
                      trailingAction={manage('title')}
                    />
                  )}
                  <div className="personal-spacer" />
                  {canRenderField(field('age')) && (
                    <BsNumberInputControl
                      fieldName="age"
                      allowNegative={false}
                      clearable
                    />
                  )}
                  {canRenderField(field('gender')) && (
                    <BsComboboxControl
                      fieldName="gender"
                      options={choiceOptions('gender')}
                      clearable
                      trailingAction={manage('gender')}
                    />
                  )}
                  {canRenderField(field('childCount')) && (
                    <BsNumberInputControl
                      fieldName="childCount"
                      allowNegative={false}
                      clearable
                    />
                  )}
                  {canRenderField(field('customerId')) && (
                    <CustomerLookup fieldName="customerId" />
                  )}
                  {canRenderField(field('inventoryGroupId')) && (
                    <InventoryGroupLookup
                      value={inventoryGroupId}
                      onChange={groupId => updateValues(current =>
                        (current.inventoryGroupId ?? null) === groupId
                          ? {}
                          : { inventoryGroupId: groupId, inventoryId: null },
                      )}
                    />
                  )}
                  {canRenderField(field('inventoryId')) && (
                    <InventoryLookup
                      groupId={inventoryGroupId}
                      value={selectedValues?.inventoryId ?? null}
                      onChange={inventoryId => updateValues(current =>
                        current.inventoryGroupId === inventoryGroupId
                          ? { inventoryId }
                          : {},
                      )}
                    />
                  )}
                </GcPageColumn>
              </GcPageColumns>
            </GcFieldScope>
          </GcSectionForm>

          {/* #region 04 - Business Information: three fields, parent form session */}
          <GcSectionForm title="Business Information" sectionId="business-information" collapsible defaultOpen keepMounted>
            <GcFieldScope controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
              <GcPageColumns layout="grid" gap="0" className="app-personal-layout">
                <GcPageColumn span={12} md={6} className="personal-left">
                  {canRenderField(field('company')) && (
                    <BsInputControl fieldName="company" clearable />
                  )}
                  {canRenderField(field('occupation')) && (
                    <BsComboboxControl
                      fieldName="occupation"
                      options={legacyOptions('occupation')}
                      clearable
                    />
                  )}
                  {canRenderField(field('jobTitle')) && (
                    <BsComboboxControl
                      fieldName="jobTitle"
                      options={legacyOptions('jobTitle')}
                      clearable
                    />
                  )}
                </GcPageColumn>
              </GcPageColumns>
            </GcFieldScope>
          </GcSectionForm>
          {/* #endregion */}

          <BsTabControl appearance="office" label="Client Additional Information" defaultActiveTabId="kyc" keepMounted>
            <BsTabPage tabId="kyc" title="Know Your Client" validateOnTabLeave={Boolean(tabLeaveValidation?.kyc)} onValidateLeave={tabLeaveValidation?.kyc}>
          {/* #region 05 - Know Your Client: six left + five right, same Save */}
          <GcSectionForm title="Know Your Client" sectionId="know-your-client" hideHeader collapsible defaultOpen keepMounted>
            <GcFieldScope controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
              <GcPageColumns layout="grid" gap="0" className="app-personal-layout">
                <GcPageColumn span={12} md={6} className="personal-left">
                  {canRenderField(field('favoriteDrink')) && (
                    <BsComboboxControl
                      fieldName="favoriteDrink"
                      options={legacyOptions('favoriteDrink')}
                      clearable
                    />
                  )}
                  {canRenderField(field('coffee')) && (
                    <BsComboboxControl
                      fieldName="coffee"
                      options={legacyOptions('coffee')}
                      clearable
                    />
                  )}
                  {canRenderField(field('kyc')) && (
                    <BsComboboxControl
                      fieldName="kyc"
                      options={legacyOptions('kyc')}
                      clearable
                    />
                  )}
                  {canRenderField(field('hobbies')) && (
                    <BsComboboxControl
                      fieldName="hobbies"
                      options={legacyOptions('hobbies')}
                      clearable
                    />
                  )}
                  {canRenderField(field('anniversary')) && (
                    <BsDateInputControl
                      fieldName="anniversary"
                      clearable showCalendarIcon
                    />
                  )}
                  {canRenderField(field('favoriteFood')) && (
                    <BsInputControl fieldName="favoriteFood" clearable />
                  )}
                </GcPageColumn>
                <GcPageColumn span={12} md={6} className="personal-right">
                  {canRenderField(field('newsletter')) && (
                    <BsCheckboxControl fieldName="newsletter" />
                  )}
                  {canRenderField(field('holidayMailing')) && (
                    <BsCheckboxControl fieldName="holidayMailing" />
                  )}
                  {canRenderField(field('pets')) && (
                    <BsComboboxControl
                      fieldName="pets"
                      options={legacyOptions('pets')}
                      clearable
                    />
                  )}
                  {canRenderField(field('primaryCharity')) && (
                    <BsComboboxControl
                      fieldName="primaryCharity"
                      options={legacyOptions('primaryCharity')}
                      clearable
                    />
                  )}
                  {canRenderField(field('sportsTeam')) && (
                    <BsComboboxControl
                      fieldName="sportsTeam"
                      options={legacyOptions('sportsTeam')}
                      clearable
                    />
                  )}
                </GcPageColumn>
              </GcPageColumns>
            </GcFieldScope>
          </GcSectionForm>
          {/* #endregion */}
            </BsTabPage>
            <BsTabPage tabId="demo" title="Demo Fields" validateOnTabLeave={Boolean(tabLeaveValidation?.demo)} onValidateLeave={tabLeaveValidation?.demo}>
              <ContactDemoFieldsSection hideHeader />
            </BsTabPage>
          </BsTabControl>
        </GcPageColumn>
        <GcPageColumn span={12} xl={6}>
          {/* Persisted owner only; Phone inline CRUD is independent of Contact Save. */}
          {contactId && <PhoneNumbersSection key={contactId} contactId={contactId} contactName={contactName} editorMode="inline-outside" />}
          {contactId && <PostalAddressesSection entityTypeCode="CON" entityId={contactId} ownerName={contactName} editorMode="popup" />}

          {/* #region 06 - Contact Notes: one optional HTML string, same Contact Save */}
          <GcSectionForm title="Contact Notes" sectionId="contact-notes" collapsible defaultOpen={false} keepMounted>
            <GcFieldScope
              controls={{
                fieldChrome: 'standard',
                layout: 'vertical',
                reserveMessageSpace: false,
              }}
            >
              {canRenderField(field('notesHtml')) && (
                <BsRichTextEditor
                  fieldName="notesHtml"
                  valueFormat="html"
                  placeholder="Add contact notes..."
                  {...notesEditorSettings}
                />
              )}
            </GcFieldScope>
          </GcSectionForm>
          {/* #endregion */}
        </GcPageColumn>
      </GcPageColumns>
    </GcFieldScope>
  );
  // #endregion
}
