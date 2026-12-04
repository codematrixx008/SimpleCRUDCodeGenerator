import type { BsSectionShellProps } from 'my-bs-controls';

export interface OwnedSectionKey { entityTypeId: number; entityId: string }
export interface OwnedSectionOwner extends OwnedSectionKey { displayName: string; canWrite: boolean }
export interface OwnedSectionPlacement extends Pick<BsSectionShellProps, 'appSectionId'> { owner: OwnedSectionOwner; sectionId: string }

export function ownerQuery({ entityTypeId, entityId }: OwnedSectionKey) {
  return new URLSearchParams({ entityTypeId: String(entityTypeId), entityId }).toString();
}

/** Stable identity includes both keys, including when different types share the same record ID. */
export function ownedSectionKey({ entityTypeId, entityId }: OwnedSectionKey) {
  return JSON.stringify([entityTypeId, entityId]);
}
