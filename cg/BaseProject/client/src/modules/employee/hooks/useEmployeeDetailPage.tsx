import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { failureMessage } from '../../../framework/data/api/apiFailure';
import { useRef } from 'react';
import {
  ActionId,
  bsStandardAction,
  useBsMessages,
  useBsNotify,
  useBsEntityCreate,
  useBsPageActions,
  useBsPageContext,
  useBsPageHeadingNode,
  useBsPageHeader,
  useBsPendingPage,
  type BsEntityBinding,
  type BsTranslate,
} from 'my-bs-controls';
import { normalizePhoneText } from 'my-bs-controls/forms';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import type { ApiIssue } from '../../../framework/data/api/crudApi';
import {
  useAddEmployeeMutation,
  useGetEmployeeQuery,
  useSaveEmployeeMutation,
} from '../data/employee.queries';
import { EMPLOYEES_IDS } from '../ids';
import { EMPLOYEE_FIELD_ADAPTERS } from '../config/employee.schema';
import { EMPLOYEE_FORM_FIELDS, validateEmployee } from '../config/employee.validation';
import {
  emptyEmployee,
  employeeToForm,
  type EmployeeCreateRequest,
  type EmployeeEntity,
  type EmployeePatchRequest,
} from '../model/EmployeeModel';

type EmployeeMessage = {
  key: string;
  fallback: string;
  values?: Record<string, string | number>;
};

export function validationFeedback(count: number): EmployeeMessage {
  return {
    key: 'employees.validationCount',
    fallback: 'Please correct {{count}} Employee field(s).',
    values: { count },
  };
}

function employeeSaveFailure(error: unknown) {
  const problem = error as {
    error?: string;
    data?: { errors?: Record<string, string>; code?: string; issues?: ApiIssue[] };
  };
  const errors = problem?.data?.errors;
  const issues = problem?.data?.issues?.map((issue) => ({
    id: issue.field + '.' + issue.code,
    field: issue.field,
    rule: issue.code,
    code: issue.code,
    message: errors?.[issue.field] ?? problem.error ?? 'Request failed',
    args: issue.params,
    origin: 'server' as const,
    severity: 'error' as const,
  }));
  return { ok: false as const, message: failureMessage(error), errors, issues };
}

function employeeDisplayName(record: EmployeeEntity) {
  return record.fullName;
}

export function employeeEditHeadings(record: EmployeeEntity, translate: BsTranslate) {
  return [
    {
      tab: translate('Employee', 'Employee'),
      value: record.fullName,
      recordId: String(record.employeeId),
    },
  ];
}

export function useEmployeeDetailPage() {
  // #region 03 - Page Setup and Record Loading
  const page = useBsPageContext();
  const translate = useBsMessages();
  const creating = page.recordId === null;
  const employeeId = Number(page.recordId);
  const validId = /^[1-9]\d*$/.test(String(page.recordId)) && employeeId <= 2147483647;
  const { data, isLoading, isError, error, refetch } = useGetEmployeeQuery(employeeId, {
    skip: creating || !validId,
  });
  // Register at the page boundary, not just in the nested editor. This also
  // updates the heading when an ID-bound query finishes loading or refetches.
  const recordName = creating
    ? translate('New', 'New')
    : data
      ? employeeDisplayName(data)
      : translate('Detail', 'Detail');
  const heading = translate('employees.title', 'Employee : {{label}}', { label: recordName });
  // Page-owned ReactNode heading: developers can replace this JSX with any
  // content (including multiple nested parent/child levels). The simple
  // BsPageHeading[] registration remains a fallback for older consumers.
  useBsPageHeadingNode(
    <div className="page-heading-levels">
      <h1 className="page-heading-level" title={heading}>
        {heading}
      </h1>
    </div>,
    [heading],
  );
  useBsPageHeader(
    data
      ? employeeEditHeadings(data, translate)
      : [{ tab: translate('Employee', 'Employee'), value: recordName }],
  );
  return { creating, validId, data, isLoading, isError, error, refetch };
  // #endregion
}

export function useEmployeeCreateSession() {
  const page = useBsPageContext();
  const { navigateWithinWorkspace, recordCreated } = useWorkspaceCommands();
  const [add] = useAddEmployeeMutation();
  const feedback = useOperationFeedback();
  const notify = useBsNotify();
  const t = useBsMessages();
  const invalid = (count: number) => { const m = validationFeedback(count); notify.error(t(m.key, m.fallback, m.values)); };
  const savedId = useRef<number>();

  const form = useBsEntityCreate<EmployeeCreateRequest, EmployeeEntity>({
    sessionKey: page.scopeKey,
    initial: emptyEmployee(),
    schema: EMPLOYEE_FORM_FIELDS,
    validate: validateEmployee,
    invalid,
    failed: (error) => feedback.failed(error),
    commit: {
      kind: 'repository',
      create: async (request) => {
        try {
          const record = await add({
            ...request,
            phone: normalizePhoneText(request.phone),
          }).unwrap();
          savedId.current = record.employeeId;
          recordCreated(String(record.employeeId));
          feedback.success();
          return { ok: true, value: record };
        } catch (error) {
          const failure = employeeSaveFailure(error);
          return failure;
        }
      },
    },
  });
  useBsPendingPage(page.scopeKey, {
    isDirty: () => form.isDirty,
    save: form.save,
    discard: form.discard,
  });
  useEmployeeDetailActions(
    async () => {
      if ((await form.save()) && savedId.current)
        await navigateWithinWorkspace(
          EMPLOYEES_IDS.employee,
          EMPLOYEES_IDS.employeeDetail,
          String(savedId.current),
        );
    },
    form.isDirty,
    form.saving,
  );
  return { page, form };
}

export function useEmployeeDetailActions(
  save: () => Promise<boolean> | Promise<void>,
  dirty: boolean,
  saving: boolean,
) {
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  useBsPageActions([
    bsStandardAction(ActionId.Save, {
      disabled: !dirty || saving,
      onClick: () => {
        void save();
      },
    }),
    bsStandardAction(ActionId.BackToList, {
      disabled: saving,
      onClick: () => {
        void navigateWithinWorkspace(EMPLOYEES_IDS.employee, EMPLOYEES_IDS.employeeList);
      },
    }),
  ]);
}

const binding: BsEntityBinding<EmployeeEntity, EmployeeCreateRequest> = {
  idPrefix: 'employee-detail',
  fieldAdapters: EMPLOYEE_FIELD_ADAPTERS,
  sections: [{ id: 'employee-detail', fields: EMPLOYEE_FORM_FIELDS, validate: validateEmployee }],
  getRecordId: (record) => record.employeeId,
  getFields: employeeToForm,
  withFields: (record, values) => ({ ...record, ...values }),
};

export function useEmployeeEditSession(record: EmployeeEntity) {
  const [save] = useSaveEmployeeMutation();
  const feedback = useOperationFeedback();
  const notify = useBsNotify();
  const t = useBsMessages();
  const invalid = (count: number) => { const m = validationFeedback(count); notify.error(t(m.key, m.fallback, m.values)); };
  const commit = {
    kind: 'repository' as const,
    async persist(changed: EmployeeEntity) {
      const next = employeeToForm(changed);
      const old = employeeToForm(record);
      if (next.phone !== old.phone) next.phone = normalizePhoneText(next.phone);
      const changes: EmployeePatchRequest = { rowVersion: record.rowVersion };
      for (const field of Object.keys(next) as (keyof EmployeeCreateRequest)[])
        if (!Object.is(next[field], old[field])) Object.assign(changes, { [field]: next[field] });
      try {
        const updated = await save({ employeeId: record.employeeId, changes }).unwrap();
        feedback.success();
        return { ok: true as const, value: updated };
      } catch (error) {
        const failure = employeeSaveFailure(error);
        return failure;
      }
    },
  };
  return { binding, commit, invalid, failed: feedback.failed };
}
