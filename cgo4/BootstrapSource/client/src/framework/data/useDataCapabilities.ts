import { useAppSelector } from '../state/hooks';
import { useGetCapabilitiesQuery } from './api/appApi';
import { dataCapabilities } from './api/dataCapabilities';

/** A pending/unavailable server cannot advertise unsupported writes or export. */
export function useDataCapabilities() {
  const context = useAppSelector(state => state.dataContext);
  const query = useGetCapabilitiesQuery(context.scopeKey, { skip: context.source !== 'server' });
  return dataCapabilities(context.source, query.currentData);
}
