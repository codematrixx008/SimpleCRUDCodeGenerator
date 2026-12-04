import type {BsRecordPreviewConfig,BsRecordPreviewRequest} from 'my-bs-controls';
import type {PreviewSelection} from '../../framework/preview/types';
import type { AppStore } from '../../framework/state/store';
import type { PreviewWarmRequest } from '../../framework/preview/prefetch/previewPrefetchCoordinator';

/** Surface identity is separate from the grid's entity rowId. */
export interface PreviewSurface { surface: string; gridId?: number }

export interface PreviewRuntimeOptions {
  /** Generic scope input. App bindings translate it into their real API owner contract. */
  contextIds?: Readonly<Record<string, string>>;
  onOpenRecord?:(recordId:string)=>void;
}
export type PreviewGridEvent = BsRecordPreviewRequest<unknown>;
export type PreviewSelectionDraft = Omit<PreviewSelection,'source'|'mode'>;
export interface PreviewWarmWork {
  identity: string;
  eligible: (scope: string) => boolean;
  fresh: () => boolean;
  start: () => PreviewWarmRequest;
}
/** Independent content may supply optional speculative work using its own cache. */
export interface ResolvedPreview {
  selection:PreviewSelectionDraft;
  warm?: (store: AppStore) => PreviewWarmWork;
}
export interface PreviewResolveInput {
  event:PreviewGridEvent;
  recordId:string;
  userScopeKey:string;
  options:PreviewRuntimeOptions;
}
export interface PreviewBinding {
  surface:PreviewSurface['surface'];
  gridId?:number;
  columnId:string;
  config:BsRecordPreviewConfig;
  enabled?:()=>boolean;
  getRecordId:(event:PreviewGridEvent)=>string|null;
  resolve:(input:PreviewResolveInput)=>ResolvedPreview|null;
}
