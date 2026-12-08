import { BsButtonControl } from 'my-bs-controls';
import { useEffect, useRef } from 'react';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
import { useBsMessages } from 'my-bs-controls';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { BsDataGrid, type BsEnterpriseGridApi, type BsEnterpriseGridRow } from 'my-bs-controls/enterprise-grid';
import { BsChoiceManagerDialog } from 'my-bs-controls';
import { APP_CHOICE_NAME_FIELD } from '../../../modules/appChoices/config/appChoice.schema';
import type {
  AppChoice,
  AppChoiceGroup,
} from '../../../framework/dropdowns/choices/data/appChoiceRepository';

export function AppChoiceManager(props: {
  groupId: number;
  groups: AppChoiceGroup[];
  choices: AppChoice[];
  loading: boolean;
  error: string;
  isReferenced: (group: number, name: string) => boolean;
  onUpsert: (choice: AppChoice) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSelect: (choice: AppChoice) => void;
  onRetry: () => Promise<void>;
  onClose: () => void;
  onCancel?: () => void;
  selectedChoiceId?: string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const uiText = useBsMessages();
  const { watchGroupUsage } = useAppChoices();
  useEffect(() => watchGroupUsage(props.groupId), [watchGroupUsage, props.groupId]);
  const grid = useRef<BsEnterpriseGridApi<BsEnterpriseGridRow>>(null);
  const group = props.groups.find(item => item.id === props.groupId);
  const groupRevision = JSON.stringify(props.choices.filter(item => item.groupId === props.groupId));
  useEffect(() => { grid.current?.refresh(); }, [props.groupId, groupRevision]);
  return (
    <BsChoiceManagerDialog
      {...props}
      nameField={APP_CHOICE_NAME_FIELD}
      storageHint={uiText("ChoicesStoredOnServer", "Choices are stored on the server.")}
      group={group || {
        key: String(props.groupId),
        name: String(props.groupId),
      }}
      loadError={props.error}
      createChoice={name => ({
        id: `new-${crypto.randomUUID()}`,
        groupId: props.groupId,
        name,
        isActive: true,
        code: `USER_${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      })}
      renderItems={view => group ? (
        <BsDataGrid
          mode="gridId"
          key={props.groupId}
          gridId={APPLICATION_GRID_IDS.groupChoices}
          gridRef={grid}
          contextIds={{ group: Number(group.id) }}
          config={{
            mode: 'server-pagination',
            pageSize: 10,
            pageSizeOptions: [10, 25],
            height: 260,
            density: 'compact',
            showToolbar: false,
            readOnly: true,
            emptyText: 'No choices in this group.',
            features: {
              selection: false,
              editing: false,
              importing: false,
              exporting: false,
              rowContextMenu: false,
            },
          }}
          renderers={{
            choiceName: ({ row }) => {
              const item = view.items.find(choice => choice.id === String(row[83501]));
              return item && (
                <div className="bs-choice-row-actions">
                  <span aria-current={props.selectedChoiceId === item.id ? true : undefined} className={item.isActive ? undefined : 'bs-choice-inactive'}>{item.name}</span>
                  {view.isReferenced(item) && <small>{uiText('InUse', 'In use')}</small>}
                  <BsButtonControl variant="secondary" type="button" disabled={view.busy} onClick={() => view.edit(item)}>
                    {uiText("Edit", "Edit")}
                  </BsButtonControl>{' '}
                  <BsButtonControl variant="secondary" type="button" disabled={view.busy}
                    onClick={() => view.toggle(item)}>
                    {item.isActive ? uiText('Deactivate', 'Deactivate') : uiText('Activate', 'Activate')}
                  </BsButtonControl>{' '}
                  <BsButtonControl variant="secondary" type="button" disabled={view.busy}
                    onClick={() => view.remove(item)}>{uiText("Delete", "Delete")}</BsButtonControl>{' '}
                  <BsButtonControl variant="secondary" type="button" disabled={view.busy || !item.isActive}
                    onClick={() => view.select(item)}>{props.selectedChoiceId === item.id ? uiText("Selected", "Selected") : uiText("Select", "Select")}</BsButtonControl>
                </div>
              );
            },
          }}
        />
      ) : null}
    />
  );
}
