import { useEffect, useMemo, useState } from 'react';
import { useBsMessages, useBsPageContext, useBsPageHeader } from 'my-bs-controls';
import { EntityTypeService } from '../../../framework/entities/entityType.service';
import type { OwnedSectionOwner } from '../../../framework/sections/ownedSection.types';
import { fetchOwnerAccess } from '../../documents/data/document.api';
import { fetchProfileOwnerAccess } from '../data/employeeFiles.api';
import { useGetEmployeeQuery } from '../data/employee.queries';

export function useEmployeeSectionOwner(scope: 'documentsNotes' | 'profile' = 'documentsNotes') {
  const t = useBsMessages();
  const { recordId } = useBsPageContext();
  const id = recordId ?? '';
  const valid = /^[1-9]\d*$/.test(id) && Number(id) <= 2147483647;
  const { currentData, isError } = useGetEmployeeQuery(Number(id), { skip: !valid });
  const hasEmployee = Boolean(currentData);
  const displayName = currentData?.fullName ?? '';
  useBsPageHeader([
    {
      tab: t('Employee', 'Employee'),
      value: displayName || t('LoadingRecord', 'Loading record'),
      ...(displayName ? { recordId: id } : {}),
    },
  ]);
  const [access, setAccess] = useState<{
    id: string;
    scope: 'documentsNotes' | 'profile';
    entityTypeId?: number;
    canWrite?: boolean;
    error?: string;
  }>();
  const owner = useMemo<OwnedSectionOwner | undefined>(
    () =>
      hasEmployee && access?.id === id && access.scope === scope && access.entityTypeId
        ? {
            entityId: id,
            entityTypeId: access.entityTypeId,
            canWrite: Boolean(access.canWrite),
            displayName,
          }
        : undefined,
    [access, displayName, hasEmployee, id, scope],
  );

  useEffect(() => {
    if (!valid || !hasEmployee) return;
    const controller = new AbortController();
    setAccess(undefined);
    void (async () => {
      const { entityTypeId } = await EntityTypeService.requireByCode('EMP', controller.signal);
      const key = { entityTypeId, entityId: id };
      const loadAccess = scope === 'profile' ? fetchProfileOwnerAccess : fetchOwnerAccess;
      const { canWrite } = await loadAccess(key, controller.signal);
      if (!controller.signal.aborted) setAccess({ id, scope, entityTypeId, canWrite });
    })().catch((error) => {
      if (!controller.signal.aborted)
        setAccess({ id, scope, error: error instanceof Error ? error.message : String(error) });
    });
    return () => controller.abort();
  }, [id, valid, hasEmployee, scope]);

  if (!valid || isError) return { error: t('SelectASavedEmployee', 'Select a saved Employee') };
  if (access?.id === id && access.scope === scope) return { owner, error: access.error };
  return {};
}
