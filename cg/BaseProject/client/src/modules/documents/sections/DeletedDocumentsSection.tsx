import type { OwnedSectionOwner } from '../../../framework/sections/ownedSection.types';
import { AttachmentLifecycleGrid } from './AttachmentLifecycleGrid';
export function DeletedDocumentsSection({
  owner,
  onChanged,
}: {
  owner: OwnedSectionOwner;
  onChanged: () => void;
}) {
  return (
    <AttachmentLifecycleGrid
      owner={owner}
      mode="deleted"
      sectionId="deleted-documents"
      appSectionId={100303}
      onChanged={onChanged}
    />
  );
}
