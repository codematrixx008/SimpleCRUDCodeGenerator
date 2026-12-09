import { createContext, useContext } from 'react';
import type { PreviewPort } from './types';
export const PreviewContext = createContext<PreviewPort | null>(null);
export function usePreviewPort(): PreviewPort {
  const port = useContext(PreviewContext);
  if (!port) throw Error('PreviewHost is missing');
  return port;
}
