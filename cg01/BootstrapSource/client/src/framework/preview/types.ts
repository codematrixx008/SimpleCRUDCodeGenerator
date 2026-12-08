import type { ComponentType } from 'react';
/** Application-owned context; no wire response shape, module enum or cache requirement. */
export interface PreviewSelection<T = unknown> {
  key: string;
  anchorEl: HTMLElement;
  context: T;
  identity: string;
  source?: string;
  mode?: 'click' | 'hover';
}
export interface PreviewRegistration<T = unknown> {
  Content: ComponentType<{ context: T; close: () => void }>;
  ariaLabel: string;
  width?: number | string;
  className?: string;
  /** If absent, this preview has no prefetch operation. */
  warm?: (context: T, signal: AbortSignal) => void | Promise<unknown>;
}
export type PreviewRegistry = Readonly<Record<string, PreviewRegistration<never>>>;
export interface PreviewPort {
  open: <T>(selection: PreviewSelection<T>) => boolean;
  close: () => void;
  closeSource: (source: string) => void;
}
