import { ApiErrorState } from '../../../app/pages/system/ApiErrorState';
// #region 01 - Imports
import { BsFormProvider, BsModuleDetailPage, useBsMessages } from 'my-bs-controls';
import {
  useEmployeeDetailPage,
  useEmployeeCreateSession,
  useEmployeeEditSession,
  useEmployeeDetailActions,
  employeeEditHeadings,
} from '../hooks/useEmployeeDetailPage';
import { EmployeeDetailForm } from '../form/EmployeeDetailForm';
import { EMPLOYEE_FIELD_ADAPTERS } from '../config/employee.schema';
import type { EmployeeEntity, EmployeeCreateRequest } from '../model/EmployeeModel';
// #endregion

/** Page owns loading, Save and navigation; EmployeeDetailForm owns the entire layout. */
export default function EmployeeDetail() {
  const uiText = useBsMessages();
  // #region 02 - Page Setup
  const { creating, validId, data, isLoading, isError, error, refetch } = useEmployeeDetailPage();
  // #endregion

  // #region 03 - Page Layout
  if (creating) return <EmployeeCreate />;
  if (!validId) {
    return (
      <BsModuleDetailPage>
        <p role="alert">{uiText('InvalidEmployeeId', 'Invalid Employee ID.')}</p>
      </BsModuleDetailPage>
    );
  }
  if (isLoading) {
    return (
      <BsModuleDetailPage>
        <p>{uiText('LoadingEmployee', 'Loading Employee...')}</p>
      </BsModuleDetailPage>
    );
  }
  if (isError || !data) {
    return (
      <BsModuleDetailPage>
        <ApiErrorState
          error={error}
          retry={() => {
            void refetch();
          }}
        />
      </BsModuleDetailPage>
    );
  }
  return <EmployeeEdit key={data.employeeId} record={data} />;
  // #endregion
}

function EmployeeCreate() {
  // #region 04 - Create Page Layout
  const translate = useBsMessages();
  const { page, form } = useEmployeeCreateSession();
  return (
    <BsModuleDetailPage
      headings={[{ tab: translate('Employee', 'Employee'), value: translate('New', 'New') }]}
    >
      <BsFormProvider
        form={form.validation}
        idPrefix="employee-detail"
        recordKey={page.scopeKey}
        fieldAdapters={EMPLOYEE_FIELD_ADAPTERS}
      >
        <EmployeeDetailForm selectedValues={form.values} setField={form.setValue} />
      </BsFormProvider>

    </BsModuleDetailPage>
  );
  // #endregion
}

function EmployeeEdit({ record }: { record: EmployeeEntity }) {
  // #region 05 - Edit Page Layout
  const translate = useBsMessages();
  const edit = useEmployeeEditSession(record);
  // Related editors show the persisted owner, never unsaved Employee form edits.
  const employeeName = record.fullName;
  return (
    <BsModuleDetailPage<EmployeeEntity, EmployeeCreateRequest>
      source={{ kind: 'supplied', value: record }}
      headings={employeeEditHeadings(record, translate)}
      binding={edit.binding}
      commit={edit.commit}
      invalid={(errors) => edit.invalid(Object.keys(errors).length)}
      failed={edit.failed}
      render={({ form }) => (
        <>
          <EmployeeDetailForm
            selectedValues={form.values}
            employeeId={String(record.employeeId)}
            employeeName={employeeName}
            record={record}
            setField={form.setField}
          />
          <EmployeeEditActions save={form.save} dirty={form.isDirty} saving={form.isSaving} />
        </>
      )}
    />
  );
  // #endregion
}

function EmployeeEditActions({
  save,
  dirty,
  saving,
}: {
  save: () => Promise<boolean>;
  dirty: boolean;
  saving: boolean;
}) {
  useEmployeeDetailActions(save, dirty, saving);
  return null;
}
