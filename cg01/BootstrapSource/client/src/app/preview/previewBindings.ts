import type { BsRecordPreviewConfig } from 'my-bs-controls';
import { employeePreviewBindings } from '../../modules/employee/preview/employeePreview.binding';
import { phonePreviewBindings } from '../../modules/phoneNumbers/preview/phonePreview.binding';
import { resolvePreviewColumns } from './previewDefaults';
import { collectPreviewColumns, findPreviewBinding as findBinding, resolvePreviewEvent as resolveEvent } from './previewBindingResolver';
import type { PreviewBinding, PreviewGridEvent, PreviewRuntimeOptions, PreviewSurface, ResolvedPreview } from './previewBinding.types';

/** Composition only; module-specific identities and data live with their owners. */
export const previewBindings: readonly PreviewBinding[] = [...employeePreviewBindings, ...phonePreviewBindings];

export function findPreviewBinding(surface: PreviewSurface, columnId: string | number,
  bindings: readonly PreviewBinding[] = previewBindings) {
  return findBinding(surface, columnId, bindings);
}
export function resolvePreviewEvent(surface: PreviewSurface, event: PreviewGridEvent,
  options: PreviewRuntimeOptions, userScopeKey: string,
  bindings: readonly PreviewBinding[] = previewBindings): ResolvedPreview | null {
  return resolveEvent(surface, event, options, userScopeKey, bindings);
}
export function previewColumnsForSurface(surface: PreviewSurface,
  bindings: readonly PreviewBinding[] = previewBindings): Readonly<Record<number, BsRecordPreviewConfig>> {
  return resolvePreviewColumns(collectPreviewColumns(surface, bindings));
}
