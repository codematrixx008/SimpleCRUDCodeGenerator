import { useBsMessages } from 'my-bs-controls';
import { DocumentsSection } from '../../documents/sections/DocumentsSection';
import { useEmployeeSectionOwner } from '../hooks/useEmployeeSectionOwner';

export default function EmployeeDocumentsPage() {
  const t = useBsMessages();
  const { owner, error } = useEmployeeSectionOwner();
  if (error) return <p role="alert">{error}</p>;
  if (!owner) return <p role="status">{t('LoadingRecord', 'Loading record')}</p>;
  return (
    <DocumentsSection
      key={owner.entityId}
      sectionId="employee-documents"
      appSectionId={100301}
      owner={owner}
    />
  );
}
