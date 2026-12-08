import { BsModuleDetailPage } from 'my-bs-controls';
import { AppChoiceDetailForm } from '../form/AppChoiceDetailForm';
import { useAppChoiceDetailPage } from '../hooks/useAppChoiceDetailPage';

export default function AppChoiceDetail() {
  return (
    <BsModuleDetailPage>
      <AppChoiceDetailContent />
    </BsModuleDetailPage>
  );
}

// Keep the session below the existing heading boundary.
function AppChoiceDetailContent() {
  const form = useAppChoiceDetailPage();
  return <AppChoiceDetailForm form={form} />;
}
