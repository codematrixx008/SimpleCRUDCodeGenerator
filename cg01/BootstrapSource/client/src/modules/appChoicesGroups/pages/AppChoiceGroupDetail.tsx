import { BsModuleDetailPage } from 'my-bs-controls';
import { AppChoiceGroupDetailForm } from '../form/AppChoiceGroupDetailForm';
import { useAppChoiceGroupDetailPage } from '../hooks/useAppChoiceGroupDetailPage';

export default function AppChoiceGroupDetail() {
  return (
    <BsModuleDetailPage>
      <AppChoiceGroupDetailContent />
    </BsModuleDetailPage>
  );
}

// Keep the session below the existing heading boundary.
function AppChoiceGroupDetailContent() {
  const form = useAppChoiceGroupDetailPage();
  return <AppChoiceGroupDetailForm form={form} />;
}
