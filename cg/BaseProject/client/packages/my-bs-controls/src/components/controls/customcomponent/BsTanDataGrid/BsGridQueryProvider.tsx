import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/** Required only by infinite grids. Safe to keep around the whole application. */
export function BsGridQueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = React.useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
