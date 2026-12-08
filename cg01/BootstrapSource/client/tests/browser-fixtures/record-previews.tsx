import { createRoot } from 'react-dom/client';
import { BsButtonControl, BsRecordPreviewFields } from 'my-bs-controls';
import { PreviewHost, usePreviewPort, type PreviewRegistry } from '../../src/framework/preview';

function SampleContent({ context, close }: { context: { name: string }; close: () => void }) {
  return <article className="bs-record-preview-body">
    <h2>{context.name}</h2>
    <BsRecordPreviewFields fields={[{ key: 'reference', label: 'Reference', value: 'F-42' }]}/>
    <BsButtonControl onClick={close}>Close</BsButtonControl>
  </article>;
}
const registry: PreviewRegistry = { 'sample-summary': { Content: SampleContent, ariaLabel: 'Sample preview', className: 'bs-record-preview' } };
function Trigger({ empty = false }: { empty?: boolean }) {
  const port = usePreviewPort();
  return <BsButtonControl onClick={event => {
    const opened = port.open({ key: 'sample-summary', anchorEl: event.currentTarget, identity: 'fixture-42', context: { name: 'Independent custom preview' }, mode: 'click' });
    if (empty) event.currentTarget.dataset.opened = String(opened);
  }}>{empty ? 'Empty registry (must not open)' : 'Open custom preview'}</BsButtonControl>;
}
createRoot(document.getElementById('root')!).render(<main>
  <PreviewHost registry={registry}><Trigger/></PreviewHost>
  <PreviewHost registry={{}}><Trigger empty/></PreviewHost>
</main>);
