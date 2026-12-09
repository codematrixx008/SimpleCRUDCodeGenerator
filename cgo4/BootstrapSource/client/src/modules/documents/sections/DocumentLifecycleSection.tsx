import type { OwnedSectionOwner } from '../../../framework/sections/ownedSection.types';
import { AttachmentLifecycleGrid } from './AttachmentLifecycleGrid';
export function DocumentLifecycleSection({
  owner,
  onChanged,
}: {
  owner: OwnedSectionOwner;
  onChanged: () => void;
}) {
  return (
    <AttachmentLifecycleGrid
      owner={owner}
      mode="versions"
      sectionId="document-version-history"
      appSectionId={100302}
      onChanged={onChanged}
    />
  );
}
