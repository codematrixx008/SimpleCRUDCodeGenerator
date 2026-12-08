import { useBsMessages } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { OwnedSectionGrid } from '../../../framework/sections/OwnedSectionGrid';
import { ownedSectionKey, type OwnedSectionPlacement } from '../../../framework/sections/ownedSection.types';
import { NoteSectionCrudForm } from '../form/NoteSectionCrudForm';
import { emptyNote } from '../model/NoteModel';

export function NotesSection(props: OwnedSectionPlacement) {
  const t = useBsMessages();
  return (
    <OwnedSectionGrid
      key={ownedSectionKey(props.owner)}
      {...props}
      gridId={APPLICATION_GRID_IDS.ownerNotes}
      title={t('Notes', 'Notes')}
      recordLabel={t('Note', 'Note')}
      emptyValues={emptyNote}
      Form={NoteSectionCrudForm}
    />
  );
}
