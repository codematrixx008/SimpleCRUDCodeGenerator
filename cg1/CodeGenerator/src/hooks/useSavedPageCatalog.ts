import { useCallback, useEffect, useRef, useState } from 'react';
import { designerApi } from '../api/designerApi';
import type { DesignerPage } from '../models/designer/DesignerDocument';
import { getApiFailure } from '../util/httpClient';

/** Only the newest catalog request may update the sidebar. */
export function useSavedPageCatalog() {
  const [pages, setPages] = useState<DesignerPage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  useEffect(() => () => { sequence.current++; }, []);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    setLoading(true);
    setError('');
    try {
      const rows = await designerApi.designs();
      if (request === sequence.current) setPages(rows);
      return rows;
    } catch (failure) {
      if (request === sequence.current) setError(getApiFailure(failure).message);
      return null;
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, []);
  return { pages, loading, error, refresh };
}
