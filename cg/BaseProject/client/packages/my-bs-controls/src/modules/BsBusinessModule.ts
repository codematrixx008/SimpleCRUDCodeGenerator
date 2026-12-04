/** Common identity for navigable and embedded business modules. No application dependencies. */
export interface BsBusinessModule {
  key: string;
  label: string;
  capability: 'crud' | 'read-only' | 'workflow';
  navigation?: { parentTabId: number | string };
  publicCapabilities?: Readonly<Record<string, () => Promise<unknown>>>;
}
