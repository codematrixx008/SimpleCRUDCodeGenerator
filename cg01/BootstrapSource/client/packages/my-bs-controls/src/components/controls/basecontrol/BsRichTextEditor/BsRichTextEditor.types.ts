import type { AriaAttributes, FocusEvent } from 'react';
import type { Editor, Extensions, JSONContent } from '@tiptap/core';
import type { BsCommonProps, BsFieldChromeProps } from '../BsCommon/BsCommon';

export interface RichTextDocument {
  schemaVersion: 1;
  format: 'json';
  doc: JSONContent;
}

export type RichTextValue = string | RichTextDocument | null;
export type RichTextValueFormat = 'html' | 'json';
export type RichTextOutput<F extends RichTextValueFormat> = F extends 'json' ? RichTextDocument : string;
export type RichTextMode = 'compact' | 'standard' | 'advanced';
export type RichTextOrigin = 'user' | 'command' | 'paste' | 'upload' | 'external' | 'clear';

export interface RichTextChange<F extends RichTextValueFormat = RichTextValueFormat> {
  value: RichTextOutput<F>;
  document: RichTextDocument;
  html: string;
  text: string;
  isEmpty: boolean;
  wordCount: number;
  characterCount: number;
  origin: RichTextOrigin;
}

/** Optional application-owned commands; IDs must not collide with built-in command names. */
export interface RichTextCustomCommand {
  id: string;
  label: string;
  run: (editor: Editor) => void;
  isEnabled?: (editor: Editor) => boolean;
}

export interface RichTextUploadResult {
  url: string;
  alt?: string;
}

export interface RichTextUploadContext {
  signal: AbortSignal;
  onProgress?: (percent: number) => void;
}

export interface RichTextInsertable {
  id: string;
  label: string;
  content: Exclude<RichTextValue, null>;
}

export interface BsRichTextEditorHandle {
  focus(position?: 'start' | 'end'): void;
  blur(): void;
  clear(): void;
  selectAll(): void;
  getDocument(): RichTextDocument;
  getHTML(): string;
  /** Export with the configured onBeforeExport hook (HTML, versioned JSON, or plain text). */
  exportContent(format: 'html' | 'json' | 'text'): string | RichTextDocument;
  getText(): string;
  isEmpty(): boolean;
  isFocused(): boolean;
  insertText(text: string): void;
  insertHTML(html: string): void;
  insertTemplate(id: string): void;
  insertSnippet(id: string): void;
  undo(): void;
  redo(): void;
  openFind(): void;
  openSource(): void;
}

interface RichTextEditorOptions
  extends BsCommonProps, Omit<BsFieldChromeProps, 'children'>, AriaAttributes {
  readOnly?: boolean;
  mode?: RichTextMode;
  toolbarPosition?: 'top' | 'bottom';
  toolbar?: readonly (readonly string[])[];
  features?: Readonly<Record<string, boolean>>;
  placeholder?: string;
  minHeight?: number | string;
  maxHeight?: number | string;
  showStatusBar?: boolean;
  showBubbleToolbar?: boolean;
  showContextMenu?: boolean;
  clearable?: boolean;
  direction?: 'auto' | 'ltr' | 'rtl';
  locale?: string;
  spellCheck?: boolean;
  fonts?: readonly string[];
  fontSizes?: readonly number[];
  colors?: readonly string[];
  minLength?: number;
  maxLength?: number;
  maxCharacters?: number;
  maxWords?: number;
  countMediaAsContent?: boolean;
  templates?: readonly RichTextInsertable[];
  snippets?: readonly RichTextInsertable[];
  customExtensions?: Extensions;
  customCommands?: readonly RichTextCustomCommand[];
  shortcuts?: { find?: boolean; link?: boolean; slash?: boolean };
  onBeforeImport?: (value: Exclude<RichTextValue, null>) => Exclude<RichTextValue, null> | null;
  onBeforeExport?: (detail: RichTextChange) => Exclude<RichTextValue, null> | null;
  sanitizePolicy?: { maxInputLength?: number; allowRelativeLinks?: boolean };
  uploadImage?: (file: File, context: RichTextUploadContext) => Promise<RichTextUploadResult>;
  uploadConstraints?: { timeoutMs?: number; maxBytes?: number; allowedMimeTypes?: readonly string[]; maxWidth?: number; maxHeight?: number };
  allowImageUrls?: boolean;
  onUploadError?: (error: Error) => void;
  onContentError?: (error: Error) => void;
  onFocus?: (event: FocusEvent<HTMLDivElement>) => void;
  onBlur?: (event: FocusEvent<HTMLDivElement>) => void;
  name?: string;
  testId?: string;
}

type ValueProps<F extends RichTextValueFormat> = {
  value?: RichTextOutput<F> | null;
  defaultValue?: RichTextOutput<F> | null;
  onValueChange?: (value: RichTextOutput<F>, detail: RichTextChange<F>) => void;
  onChange?: (detail: RichTextChange<F>) => void;
};

export type BsRichTextEditorProps =
  | (RichTextEditorOptions & ValueProps<'html'> & { valueFormat?: 'html' })
  | (RichTextEditorOptions & ValueProps<'json'> & { valueFormat: 'json' });
