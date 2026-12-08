import { useBsMessages } from 'my-bs-controls';
import { UnavailableOwnerSectionGrid } from '../../../framework/gridById/UnavailableOwnerSectionGrid';
import { useSectionToolbarActionIds } from '../../../framework/pageFramework/toolbar/useSectionToolbarActionIds';
import { filterRegisteredCustomActions } from '../../../framework/pageFramework/toolbar/toolbarVisibility';
import { retainedDocumentToolbarIds } from '../../documents/config/documentToolbarActions';
import { AttachmentLifecycleGrid } from '../../documents/sections/AttachmentLifecycleGrid';
import { useEmployeeSectionOwner } from '../hooks/useEmployeeSectionOwner';
export function EmployeeFileVersionsSection({
  employeeId,
  onPhoto,
  onResume,
}: {
  employeeId?: string;
  onPhoto: (id: number | null) => void;
  onResume: (id: number | null) => void;
}) {
  if (!employeeId) return <UnavailableProfileVersions />;
  return <SavedProfileVersions key={employeeId} onPhoto={onPhoto} onResume={onResume} />;
}

function UnavailableProfileVersions() {
  const t = useBsMessages();
  const effectiveActions = useSectionToolbarActionIds('employee-file-versions');
  const actions = [
    { id: 'preview-retained', label: t('Preview', 'Preview'), disabled: true },
    { id: 'download-retained', label: t('Download', 'Download'), disabled: true },
    { id: 'use-profile-version', label: t('UseVersionOnEmployeeSave', 'Use version on Employee Save'), disabled: true },
    { id: 'refresh-retained', label: t('Refresh', 'Refresh'), disabled: true },
  ];
  return (
    <UnavailableOwnerSectionGrid
      gridId={1032} sectionId="employee-file-versions" defaultOpen={false} hasDownloadExports={false}
      title={t('ProfileFileVersions', 'Profile file versions')}
      message={t('SaveEmployeeFirst', 'Save Employee first.')}
      appSectionId={100210}
      sectionActions={filterRegisteredCustomActions(actions, retainedDocumentToolbarIds, effectiveActions)}
    />
  );
}

function SavedProfileVersions({ onPhoto, onResume }: {
  onPhoto: (id: number | null) => void;
  onResume: (id: number | null) => void;
}) {
  const { owner } = useEmployeeSectionOwner('profile');
  if (!owner) return null;
  return (
    <AttachmentLifecycleGrid
      mode="profile"
      owner={owner}
      sectionId="employee-file-versions"
      appSectionId={100210}
      onProfileVersion={(kind, id) => (kind === 'photo' ? onPhoto(id) : onResume(id))}
    />
  );
}
