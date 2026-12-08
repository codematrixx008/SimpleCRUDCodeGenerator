/** Pure display mapping for the existing choice controls. No browser persistence. */
import type { ChoiceValueMode } from '../../../../modules/appChoices/model/AppChoiceModel';

export interface AppChoiceGroup {
  id: number;
  key: string;
  name: string;
  isActive: boolean;
}

export interface AppChoice {
  id: string;
  groupId: number;
  code: string;
  name: string;
  labels?: Record<string, string>;
  isActive: boolean;
}

/**
 * Preserve the configured choice value mode independently from numeric group identity.
 */
export function optionsForGroup(
  choices: readonly AppChoice[],
  groupId: number,
  currentValue = '',
  valueMode: ChoiceValueMode = 'name',
  labelFor: (choice: AppChoice) => string = choice => choice.name,
) {
  return commonOptionsForGroup(choices, groupId, currentValue, valueMode, labelFor)
    .map(item => ({ value: String(item.value), label: item.displayText, disabled: Boolean(item.disabled) }));
}

export function choiceValue(choice: AppChoice, valueMode: ChoiceValueMode): string {
  switch (valueMode) {
    case 'id':
      return choice.id;
    case 'code':
      return choice.code;
    default:
      return choice.name;
  }
}

/** V6 common option adapter; callers must explicitly choose the existing stored value mode. */
export function commonOptionsForGroup(
  choices: readonly AppChoice[], groupId: number,
  currentValue: string | number | null, valueMode: ChoiceValueMode,
  labelFor: (choice: AppChoice) => string = choice => choice.name,
): import('../../dropdownOptions/contracts').OptionItem[] {
  return choices.filter(choice => choice.groupId === groupId)
    .map(choice => ({ id: Number(choice.id), value: valueMode === 'id' ? Number(choice.id) : choiceValue(choice, valueMode),
      displayText: labelFor(choice), disabled: !choice.isActive }))
    .filter(item => Number.isSafeInteger(item.id) && item.id > 0 && item.id <= 2147483647 && (!item.disabled ||
      currentValue !== null && String(item.value) === String(currentValue)));
}

/** Read-only grid labels include inactive stored choices without making them selectable. */
export function choiceLabelsForGroup(choices: readonly AppChoice[], groupId: number, valueMode: ChoiceValueMode,
  labelFor: (choice: AppChoice) => string = choice => choice.name): Map<string, string> {
  return new Map(choices.filter(choice => choice.groupId === groupId && /^[1-9]\d*$/.test(choice.id) && Number(choice.id) <= 2147483647)
    .map(choice => [choiceValue(choice, valueMode), labelFor(choice)]));
}
