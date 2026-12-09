// #region 01 - Imports
import { BsFormProvider, GcEntityDetailsPage } from 'my-bs-controls';
import { useContactDetailPage, useContactCreateSession, useContactEditSession, useContactDetailActions, contactEditHeadings, contactFieldAdapters } from '../hooks/useContactDetailPage';
import { ContactDetailForm } from '../form/ContactDetailForm';
import type { ContactEntity, ContactCreateRequest } from '../model/ContactModel';
import { contactPersonName } from '../config/contact.display-name';
// #endregion

/** Page owns loading, Save and navigation; ContactDetailForm owns the entire layout. */
export default function ContactDetail() {
  // #region 02 - Page Setup
  const { creating, validId, data, isLoading, isError, error } = useContactDetailPage();
  // #endregion

  // #region 03 - Page Layout
  if (creating) return <ContactCreate />;
  if (!validId) {
    return <GcEntityDetailsPage><p role="alert">Invalid Contact ID.</p></GcEntityDetailsPage>;
  }
  if (isLoading) {
    return <GcEntityDetailsPage><p>Loading Contact...</p></GcEntityDetailsPage>;
  }
  if (isError || !data) {
    return (
      <GcEntityDetailsPage>
        <p role="alert">{JSON.stringify(error ?? 'Contact not found.')}</p>
      </GcEntityDetailsPage>
    );
  }
  return <ContactEdit key={data.contactId} record={data} />;
  // #endregion
}

function ContactCreate() {
  // #region 04 - Create Page Layout
  const { page, form, message } = useContactCreateSession();
  return (
    <GcEntityDetailsPage headings={[{ tab: 'Contact', value: 'New' }]}>
      <BsFormProvider form={form.validation} idPrefix="contact-detail" recordKey={page.scopeKey} fieldAdapters={contactFieldAdapters}>
        <ContactDetailForm selectedValues={form.values} updateValues={form.setValues} />
      </BsFormProvider>
      {message && <p role="status">{message}</p>}
    </GcEntityDetailsPage>
  );
  // #endregion
}

function ContactEdit({ record }: { record: ContactEntity }) {
  // #region 05 - Edit Page Layout
  const edit = useContactEditSession(record);
  // Related editors show the persisted owner, never unsaved Contact form edits.
  const contactName = contactPersonName(record);
  return <GcEntityDetailsPage<ContactEntity, ContactCreateRequest>
    source={{ kind: 'supplied', value: record }}
    headings={contactEditHeadings(record)}
    binding={edit.binding}
    commit={edit.commit}
    invalid={errors => edit.setMessage(`Please correct ${Object.keys(errors).length} Contact field(s).`)}
    failed={error => edit.setMessage(`Save failed; draft preserved: ${String(error)}`)}
    render={({ form }) => (
      <>
        <ContactDetailForm selectedValues={form.values} updateValues={form.setValues} contactId={record.contactId} contactName={contactName} />
        <ContactEditActions save={form.save} dirty={form.isDirty} saving={form.isSaving} />
        {edit.message && <p role="status">{edit.message}</p>}
      </>
    )}
  />;
  // #endregion
}

function ContactEditActions({ save, dirty, saving }: {
  save: () => Promise<boolean>; dirty: boolean; saving: boolean;
}) {
  useContactDetailActions(save, dirty, saving);
  return null;
}
