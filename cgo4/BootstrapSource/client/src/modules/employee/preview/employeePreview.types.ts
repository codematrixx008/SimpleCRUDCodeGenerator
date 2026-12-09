import type { BsRecordPreviewDocument } from 'my-bs-controls';
export type { BsRecordPreviewDocument, BsPreviewField } from 'my-bs-controls';

export interface RecordPreviewQueryArgs {
  module: 'employees';
  recordId: string;
  previewKey: string;
  userScopeKey: string;
}
export interface EmployeePreviewContext {
  args: RecordPreviewQueryArgs;
  onOpenRecord?: () => void;
}
export interface RecordPreviewProvider {
  getPreview(args: RecordPreviewQueryArgs, options?: { signal?: AbortSignal; headers?: Record<string, string> }): Promise<BsRecordPreviewDocument>;
}
