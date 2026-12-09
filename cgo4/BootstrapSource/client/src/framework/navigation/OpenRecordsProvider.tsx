import { createContext, useContext, type ReactNode } from 'react';
import { useOpenRecordLocations } from './useOpenRecordLocations';
import { useCloseOpenRecords } from './useCloseOpenRecords';
const Context=createContext<{locations:ReturnType<typeof useOpenRecordLocations>;close:ReturnType<typeof useCloseOpenRecords>}|null>(null);
/** Account/runtime-owned lifecycle outlives leaf route mounts, including Detail-to-List. */
export function OpenRecordsProvider({children}:{children:ReactNode}) {
  const locations=useOpenRecordLocations(),close=useCloseOpenRecords(locations);
  return <Context.Provider value={{locations,close}}>{children}</Context.Provider>;
}
export function useOpenRecords(){const value=useContext(Context);if(!value)throw Error('OpenRecordsProvider is required.');return value;}
