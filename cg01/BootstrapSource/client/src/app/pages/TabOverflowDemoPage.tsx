import { useBsMessages } from 'my-bs-controls';
import { useWorkspaceModel } from '../../framework/pageFramework/WorkspaceProvider';

/** Read-only shared leaf for development-only overflow/WTN navigation tests. */
export default function TabOverflowDemoPage() {
  const uiText = useBsMessages();
  const { parent, leaf, navigation } = useWorkspaceModel();
  return (
    <section className="container-fluid py-3" aria-label="Tab overflow demo page">
      <div className="alert alert-info mb-3" role="status">
        <strong>Temporary tab overflow demo</strong> — development testing only; no records are changed.
      </div>
      <h2 className="h5">{parent.label} / {leaf.label}</h2>
      <p className="text-muted mb-2">Select another Parent or Child tab to test scrolling and navigation.</p>
      <dl className="row small mb-0">
        <dt className="col-sm-3">{uiText("Workspace", "Workspace")}</dt><dd className="col-sm-9">{navigation.workspace}</dd>
        <dt className="col-sm-3">{uiText("ParentTabId", "Parent Tab ID")}</dt><dd className="col-sm-9">{String(navigation.parentId)}</dd>
        <dt className="col-sm-3">{uiText("ChildTabId", "Child Tab ID")}</dt><dd className="col-sm-9">{String(navigation.childId)}</dd>
      </dl>
    </section>
  );
}
