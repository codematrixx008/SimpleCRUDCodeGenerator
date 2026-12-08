import { useBsMessages } from 'my-bs-controls';
import { BsFormProvider, BsModuleDetailPage } from 'my-bs-controls';
import { AddressDetailForm } from '../form/AddressDetailForm';
import {
  useAddressDetailPage,
  useAddressCreateSession,
  useAddressEditSession,
  useAddressActions,
} from '../hooks/useAddressDetailPage';
import type { AddressEntity, AddressFormValues } from '../model/AddressModel';
/** Record load / Save lifecycle; actual inline controls live in AddressDetailForm. */
export default function AddressDetail() {
  const uiText = useBsMessages();
  const detail = useAddressDetailPage();
  if (detail.creating) return <AddressCreate />;
  if (!detail.validId)
    return (
      <BsModuleDetailPage>
        <p role="alert">{uiText('InvalidAddressId', 'Invalid Address ID.')}</p>
      </BsModuleDetailPage>
    );
  if (detail.isLoading)
    return (
      <BsModuleDetailPage>
        <p>{uiText('LoadingAddress', 'Loading Address...')}</p>
      </BsModuleDetailPage>
    );
  if (detail.isError || !detail.data)
    return (
      <BsModuleDetailPage>
        <p role="alert">{uiText('AddressNotFound', 'Address not found.')}</p>
      </BsModuleDetailPage>
    );
  return <AddressEdit key={detail.data.addressId} record={detail.data} />;
}
function AddressCreate() {
  const { page, form } = useAddressCreateSession();
  return (
    <BsModuleDetailPage>
      <BsFormProvider form={form.validation} idPrefix="address-detail" recordKey={page.scopeKey}>
        <AddressDetailForm values={form.values} />
      </BsFormProvider>

    </BsModuleDetailPage>
  );
}
function AddressEdit({ record }: { record: AddressEntity }) {
  const edit = useAddressEditSession(record);
  return (
    <BsModuleDetailPage<AddressEntity, AddressFormValues>
      source={{ kind: 'supplied', value: record }}
      binding={edit.binding}
      commit={edit.commit}
      invalid={edit.feedback.invalid}
      failed={edit.feedback.failed}
      render={({ form }) => (
        <>
          <AddressDetailForm values={form.values} ownerReadOnly />
          <AddressEditActions save={form.save} dirty={form.isDirty} saving={form.isSaving} />

        </>
      )}
    />
  );
}
function AddressEditActions({
  save,
  dirty,
  saving,
}: {
  save: () => Promise<boolean>;
  dirty: boolean;
  saving: boolean;
}) {
  useAddressActions(save, dirty, saving);
  return null;
}
