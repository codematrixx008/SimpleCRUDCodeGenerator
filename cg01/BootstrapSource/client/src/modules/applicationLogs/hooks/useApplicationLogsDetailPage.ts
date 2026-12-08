import { useEffect, useState } from 'react';
import { ActionId, bsStandardAction, useBsPageActions, useBsPageContext, useBsPageHeader } from 'my-bs-controls';
import { applicationLogService } from '../data/applicationLog.service';
import type { LogDetail } from '../model/ApplicationLogModel';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { APPLICATION_LOG_IDS as ID } from '../ids';

export function useApplicationLogsDetailPage() {
  useBsPageHeader();
  const { recordId } = useBsPageContext();
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  useBsPageActions([
    bsStandardAction(ActionId.BackToList, {
      onClick: () => void navigateWithinWorkspace(ID.applicationLogs, ID.list, null),
    }),
  ]);
  const [loaded, setLoaded] = useState<{ id: string; detail: LogDetail }>();
  const [error, setError] = useState<unknown>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoaded(undefined);
    setError(null);
    if (recordId)
      void applicationLogService
        .detail(recordId, controller.signal)
        .then((detail) => {
          if (!controller.signal.aborted) setLoaded({ id: recordId, detail });
        })
        .catch((issue) => {
          if (!controller.signal.aborted) setError(issue);
        });
    return () => controller.abort();
  }, [recordId, retry]);
  return {
    recordId,
    detail: loaded?.id === recordId ? loaded.detail : undefined,
    error,
    reload: () => setRetry((value) => value + 1),
  };
}
