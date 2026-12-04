import { useCallback, useEffect, useRef, useState } from 'react';
import type { BsLookupFilters, BsLookupItem } from './types';
import { bsLookupFilterKey, bsLookupNormalizeItems } from './lookupUtils';
import { useBsLookupRuntime } from './BsEntityLookupProvider';
export interface BsLookupResult {
  items: BsLookupItem[];
  loading: boolean;
  loaded: boolean;
  error: Error | null;
  refresh: () => Promise<BsLookupItem[]>;
}
/** Package-owned data lifecycle; no module-specific cache or global lookup options. */
export function useBsEntityLookup({entityKey, filters = {}, enabled = true}: {
  entityKey: string; filters?: BsLookupFilters; enabled?: boolean;
}): BsLookupResult {
  const { definitions } = useBsLookupRuntime();
  const definition = definitions[entityKey];
  const filterKey = bsLookupFilterKey(filters);
  const [state, setState] = useState<{key:string;items:BsLookupItem[];loading:boolean;loaded:boolean;error:Error|null}>({key:'',items:[],loading:false,loaded:false,error:null});
  const generation = useRef(0);
  const activeController = useRef<AbortController | null>(null);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  const requestKey = `${entityKey}::${enabled}::${filterKey}`;
  const currentRequestKey = useRef(requestKey);
  currentRequestKey.current = requestKey;
  const refresh = useCallback(async () => {
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;
    const requestGeneration = ++generation.current;
    const key = requestKey;
    if (!enabled) {
      setState({key,items:[],loading:false,loaded:false,error:null});
      return [];
    }
    setState({key,items:[],loading:true,loaded:false,error:null});
    try {
      if (!definition || !('load' in definition)) throw new Error(`Entity '${entityKey}' is not registered in BsEntityLookupProvider.`);
      const options = bsLookupNormalizeItems(await definition.load({entityKey, filters:{...filtersRef.current}, signal:controller.signal}));
      if (!controller.signal.aborted && requestGeneration === generation.current && key === currentRequestKey.current) {
        setState({key,items:options,loading:false,loaded:true,error:null});
      }
      return controller.signal.aborted || key !== currentRequestKey.current ? [] : options;
    } catch (caught) {
      if (controller.signal.aborted || key !== currentRequestKey.current) return [];
      const error = caught instanceof Error ? caught : new Error(String(caught));
      setState({key,items:[],loading:false,loaded:false,error});
      throw error;
    }
  }, [definition, entityKey, enabled, requestKey]);
  useEffect(() => {
    void refresh().catch(() => {});
    return () => { generation.current++; activeController.current?.abort(); };
  }, [refresh]);
  // Old responses MUST NOT render while parent filters change (race-safe cascading).
  if (state.key !== requestKey) return {items:[],loading:enabled,loaded:false,error:null,refresh};
  return {...state,refresh};
}
