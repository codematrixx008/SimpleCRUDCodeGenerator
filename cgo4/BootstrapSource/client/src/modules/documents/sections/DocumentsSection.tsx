import { APP_CHOICE_GROUP_IDS } from '../../../framework/dropdowns/choices/appChoiceGroupIds';
import { useState } from 'react';
import { DocumentUploadQueue } from './DocumentUploadQueue';
import { DocumentLifecycleSection } from './DocumentLifecycleSection';
import { DeletedDocumentsSection } from './DeletedDocumentsSection';
import { useBsMessages } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
import { OwnedSectionGrid } from '../../../framework/sections/OwnedSectionGrid';
import { ownedSectionKey, type OwnedSectionPlacement } from '../../../framework/sections/ownedSection.types';
import { DocumentSectionCrudForm } from '../form/DocumentSectionCrudForm';
import { emptyDocument } from '../model/DocumentModel';

export function DocumentsSection(props: OwnedSectionPlacement) {
  // Remount local editor/upload/lifecycle state when either owner key changes.
  return <DocumentsOwnerContent key={ownedSectionKey(props.owner)} {...props} />;
}

function DocumentsOwnerContent(props: OwnedSectionPlacement) {
  const t = useBsMessages();
  const [revision, setRevision] = useState(0);
  const changed = () => setRevision((value) => value + 1);
  const choices = useAppChoices();
  const labels = choices.labelsForGroup(APP_CHOICE_GROUP_IDS.documentType, 'id');
  return (
    <>
      <DocumentUploadQueue owner={props.owner} onUploaded={changed} />
      <OwnedSectionGrid
        refreshKey={revision}
        {...props}
        gridId={APPLICATION_GRID_IDS.ownerDocuments}
        title={t('Documents', 'Documents')}
        recordLabel={t('Document', 'Document')}
        emptyValues={emptyDocument}
        Form={DocumentSectionCrudForm}
        resolveValueLabel={(column, value) =>
          column === '84303' ? (labels.get(value) ?? value) : value
        }
      />
      <DocumentLifecycleSection
        key={'versions-' + revision}
        owner={props.owner}
        onChanged={changed}
      />
      <DeletedDocumentsSection
        key={'deleted-' + revision}
        owner={props.owner}
        onChanged={changed}
      />
    </>
  );
}
