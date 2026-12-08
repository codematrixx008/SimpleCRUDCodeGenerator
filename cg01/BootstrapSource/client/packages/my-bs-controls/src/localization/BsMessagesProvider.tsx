import { createContext, useContext, type ReactNode } from 'react';

export type BsTranslate = (key: string, fallback: string, values?: Record<string, string | number>, namespace?: string) => string;

const english: BsTranslate = (_key, fallback, values) =>
  fallback.replace(/\{\{(\w+)\}\}/g, (token, name: string) => String(values?.[name] ?? token));
const Context = createContext<BsTranslate>(english);

export function BsMessagesProvider({ translate, children }: { translate: BsTranslate; children: ReactNode }) {
  return <Context.Provider value={translate}>{children}</Context.Provider>;
}

export function useBsMessages(): BsTranslate {
  return useContext(Context);
}
