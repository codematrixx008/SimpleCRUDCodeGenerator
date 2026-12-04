import { useRef } from 'react';
import { useBsMessages } from 'my-bs-controls';
import { useApplicationFrame } from '../../../framework/runtime/applicationUi';
import type { OptionPopupProps } from '../../../framework/dropdowns/actions/OptionActionHost';
import { useAppChoices } from '../../../framework/dropdowns/choices/AppChoicesProvider';
import { choiceValue, commonOptionsForGroup } from '../../../framework/dropdowns/choices/data/appChoiceRepository';
import { AppChoiceManager } from './AppChoiceManager';
import type { ChoiceValueMode } from '../../../modules/appChoices/model/AppChoiceModel';
/** Adapter only: retain the single existing provider and the single existing CRUD manager. */
export function AppChoiceActionPopup({ context, currentValue, onComplete, onBusyChange, onDataChanged, isCurrent }: OptionPopupProps) {
  const choices = useAppChoices();
  const { notify } = useApplicationFrame();
  const t = useBsMessages();
  const groupId = Number(context.groupId);
  const mode = context.valueMode as ChoiceValueMode;
  const { refreshGroup } = choices;
  const changed = useRef(false);
  const selectedChoiceId = choices.appChoices.find(choice => choice.groupId === groupId && choice.isActive && currentValue !== null && String(choiceValue(choice, mode)) === String(currentValue))?.id;
  return <AppChoiceManager groupId={groupId} groups={choices.appChoiceGroups} choices={choices.appChoices} {...choices.groupStatus(groupId)}
    selectedChoiceId={selectedChoiceId} isReferenced={choices.isChoiceReferenced}
    onUpsert={async choice => { if (isCurrent && !isCurrent()) throw Error(t('ChoiceSessionChanged', 'Choice session changed.')); await choices.saveAppChoice(choice); changed.current = true; onDataChanged?.(); notify.success(`AppChoice "${choice.name}" saved`); }}
    onDelete={async id => { if (isCurrent && !isCurrent()) throw Error(t('ChoiceSessionChanged', 'Choice session changed.')); const choice = choices.appChoices.find(item => item.id === id); await choices.deleteAppChoice(id); changed.current = true; onDataChanged?.(); if (choice) notify.success(`AppChoice "${choice.name}" deleted`); }} onBusyChange={onBusyChange}
    onSelect={choice => {
      if (!choice.isActive || choice.groupId !== groupId || !/^\d+$/.test(choice.id)) return;
      const value = choiceValue(choice, mode);
      const label = choices.options(groupId, value, mode).find(item => item.value === value)?.label ?? choice.name;
      const [item] = commonOptionsForGroup([choice], groupId, value, mode, () => label);
      if (item) onComplete({ status: 'selected', groupId, dataChanged: changed.current, item });
    }} onRetry={() => refreshGroup(groupId)} onClose={() => onComplete({ status: 'closed', groupId, dataChanged: changed.current })}
    onCancel={() => onComplete({ status: 'cancelled', groupId, dataChanged: changed.current })}/>;
}
