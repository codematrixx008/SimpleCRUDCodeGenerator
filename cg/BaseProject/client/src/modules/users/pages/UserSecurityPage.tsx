import { BsFormProvider, BsModuleDetailPage, useBsForm, useBsMessages } from 'my-bs-controls';
import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
import { useUserBackAction, useUserDetailPage } from '../hooks/useUserDetailPage';
import { useGetUserSecurityQuery } from '../data/userSecurity.queries';
import { useUserSecurityAction } from '../hooks/useUserSecurityAction';
import { USER_SECURITY_FIELDS } from '../config/userSecurity.schema';
import { UserSecurityForm } from '../form/UserSecurityForm';
import type { UserSecurity } from '../model/UserSecurityModel';
export default function UserSecurityPage() {
  const t = useBsMessages();
  useUserBackAction();
  const owner = useUserDetailPage();
  const id = Number(owner.currentData?.id ?? 0);
  const query = useGetUserSecurityQuery(id, { skip: !id });
  if (owner.isError || query.isError)
    return (
      <ApiErrorState
        error={owner.error ?? query.error}
        retry={() => {
          void owner.refetch();
          void query.refetch();
        }}
      />
    );
  if (!query.currentData) return <p role="status">{t('LoadingRecord', 'Loading record')}</p>;
  return <Security key={id} record={query.currentData} />;
}
function Security({ record }: { record: UserSecurity }) {
  const form = useBsForm({ values: record, fields: USER_SECURITY_FIELDS, recordKey: record.id });
  const action = useUserSecurityAction(record.id);
  return (
    <BsModuleDetailPage>
      <BsFormProvider form={form} idPrefix="user-security" recordKey={String(record.id)}>

        <UserSecurityForm record={record} busy={action.busy} run={action.run} />
      </BsFormProvider>
    </BsModuleDetailPage>
  );
}
