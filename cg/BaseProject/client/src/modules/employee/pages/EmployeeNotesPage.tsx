import { useBsMessages } from 'my-bs-controls';
import { NotesSection } from '../../notes/sections/NotesSection';
import { useEmployeeSectionOwner } from '../hooks/useEmployeeSectionOwner';

export default function EmployeeNotesPage() {
  const t = useBsMessages();
  const { owner, error } = useEmployeeSectionOwner();
  if (error) return <p role="alert">{error}</p>;
  if (!owner) return <p role="status">{t('LoadingRecord', 'Loading record')}</p>;
  return (
    <NotesSection
      key={owner.entityId}
      sectionId="employee-notes-list"
      appSectionId={100401}
      owner={owner}
    />
  );
}
