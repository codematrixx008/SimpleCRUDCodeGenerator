import { useEffect, useState } from 'react';
import { useAuth } from '../../../app/auth/AuthProvider';
import { applicationLogService } from '../data/applicationLog.service';

export function useApplicationLogAccess() {
  const { account } = useAuth();
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setAllowed(false);
    if (account)
      void applicationLogService
        .access(controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setAllowed(result.allowed);
        })
        .catch(() => {
          if (!controller.signal.aborted) setAllowed(false);
        });
    return () => controller.abort();
  }, [account]);
  return allowed;
}
