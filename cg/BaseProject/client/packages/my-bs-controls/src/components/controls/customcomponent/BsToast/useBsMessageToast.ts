import { useEffect, useState } from 'react';

/** One ephemeral status message, automatically dismissed after the default 2s (legacy standalone compatibility; use BsToastProvider in applications). */
export function useBsMessageToast() {
  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return { toast, setToast, notify: setToast };
}
