import { useEffect, useState } from 'react';
import { useAuth } from '../../../app/auth/AuthProvider';
import { loadUserManagementAccess } from '../data/user.api';

export function useUserManagementWriteAccess() {
  const { account } = useAuth();
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setAllowed(false);
    if (account)
      void loadUserManagementAccess(controller.signal)
        .then(result => { if (!controller.signal.aborted) setAllowed(result.canWrite); })
        .catch(() => { if (!controller.signal.aborted) setAllowed(false); });
    return () => controller.abort();
  }, [account]);
  return allowed;
}
