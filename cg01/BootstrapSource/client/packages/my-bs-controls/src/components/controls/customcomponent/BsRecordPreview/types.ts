import type { ReactNode } from 'react';
export type BsRecordPreviewFieldValue = string | number | boolean | null;
export type BsPreviewFieldFormat = 'text' | 'email' | 'phone' | 'date' | 'time' | 'datetime' | 'boolean';
export interface BsPreviewField {
  key: string; label: string; value: BsRecordPreviewFieldValue; format?: BsPreviewFieldFormat;
}
export interface BsPreviewFieldsSection {
  key: string; kind: 'fields'; title?: string; fields: BsPreviewField[];
}
export interface BsPreviewCustomSection {
  key: string; kind: 'custom'; title?: string;
  rendererKey: string; payload?: Record<string, unknown>;
}
export type BsRecordPreviewSection = BsPreviewFieldsSection | BsPreviewCustomSection;
export interface BsRecordPreviewDocument {
  version: 1; module: string; recordId: string; view: string; title: string;
  subtitle?: string; dataMode?: 'demo' | 'live'; modifiedUtc?: string | null;
  sections: BsRecordPreviewSection[];
}

export type BsRecordPreviewTrigger = 'icon-click' | 'name-hover' | 'icon-and-hover';
export type BsPreviewPrefetchMode = 'off' | 'intent' | 'visible-limited';
export interface BsRecordPreviewConfig { prefetch?: {mode:BsPreviewPrefetchMode;intentDelayMs?:number;maxItemsPerView?:number}; key: string; trigger?: BsRecordPreviewTrigger; label?: string }
export interface BsRecordPreviewRequest<T> {
  source?: 'icon-click' | 'name-hover' | 'keyboard'; row: T; rowId: string; columnId: string; previewKey: string; value: unknown; anchorEl: HTMLElement;
}
export interface BsRecordPreviewPopoverProps {
  open: boolean; anchorEl: HTMLElement | null; onClose: () => void;
  data?: BsRecordPreviewDocument; loading?: boolean;
  error?: { code: string; message: string } | null;
  focusOnOpen?: boolean;
  onPointerEnter?: () => void; onPointerLeave?: () => void;
  onRetry?: () => void; onOpenRecord?: () => void;
  customSectionRenderers?: Readonly<Record<string, (section: BsPreviewCustomSection) => ReactNode>>;
}

export type BsPreviewSectionKey = string;
export interface BsPreviewRelatedItem {id:string;label:string;status:string}
export interface BsPreviewMetric {key:string;label:string;value:string|number;unit?:string}
export type BsRecordPreviewSectionResult = {
 version:1;module:string;recordId:string;view:string;sectionKey:BsPreviewSectionKey;dataMode:'demo'|'live';
} & ({kind:'fields';fields:BsPreviewField[]}|{kind:'related-list';items:BsPreviewRelatedItem[];totalCount:number;nextCursor:string|null}|{kind:'summary';metrics:BsPreviewMetric[]});
