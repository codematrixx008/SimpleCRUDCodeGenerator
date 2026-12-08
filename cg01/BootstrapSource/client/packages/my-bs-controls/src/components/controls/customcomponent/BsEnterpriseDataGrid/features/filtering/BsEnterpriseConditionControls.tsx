import { BS_INTERNAL_AUTO_COMPLETE } from '../../../../basecontrol/BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../../../localization/BsMessagesProvider';
import { BsTemporalInput } from '../../../../basecontrol/BsDateTimeInputControl/BsTemporalInput';
import type { BsEnterpriseColumnConfig, BsEnterpriseFilterOperator } from '../../core/types';
import { inputForColumn, operatorDefinition, allowedOperatorsFor, operatorValueCount } from './FilterTypeRegistry';
import './BsEnterpriseConditionControls.css';

export interface BsEnterpriseConditionDraft { operator: BsEnterpriseFilterOperator | ''; value: string; value2: string }
interface Props {
  column: BsEnterpriseColumnConfig;
  draft: BsEnterpriseConditionDraft;
  onChange: (value: BsEnterpriseConditionDraft) => void;
  allowNone?: boolean;
  idPrefix: string;
}
/** One operator/input UI shared between the column menu and advanced rule editor. */
export function BsEnterpriseConditionControls({ column, draft, onChange, allowNone = false, idPrefix }: Props) {
  const uiText = useBsMessages();
  const inputType = inputForColumn(column);
  const count = draft.operator ? operatorValueCount(draft.operator) : 0;
  const update = (partial: Partial<BsEnterpriseConditionDraft>) => onChange({ ...draft, ...partial });
  function valueEditor(value: string, field: 'value' | 'value2', label: string) {
    if (inputType === 'date' || inputType === 'time' || inputType === 'datetime-local') {
      const kind = inputType === 'datetime-local' ? 'datetime' : inputType;
      return <BsTemporalInput autoComplete={BS_INTERNAL_AUTO_COMPLETE} key={`${column.id}-${field}-${draft.operator}`}
        kind={kind} value={value} format={column.format} aria-label={label}
        className="edg-condition-input" valueKind={column.valueKind === 'localDateTime' ? 'localDateTime' : 'instant'}
        onValueChange={next => update({ [field]: next })}
        onInvalidInput={() => update({ [field]: '' })} />;
    }
    if (inputType === 'boolean' || (inputType === 'select' && column.choices?.length)) {
      const choices = inputType === 'boolean' ? ['true', 'false'] : (column.choices ?? []);
      return <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label={label} className="edg-condition-input" value={value} onChange={e => update({ [field]: e.target.value })}>
        <option value="">{uiText("SelectValue", "Select value...")}</option>{choices.map(choice => <option key={choice} value={choice}>{column.choiceOptions?.find(option => String(option.value) === choice)?.label ?? column.displayValueLabel?.(choice) ?? choice}</option>)}
      </select>;
    }
    return <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} className="edg-condition-input" aria-label={label} type={inputType === 'select' ? 'text' : inputType} step={inputType === 'number' ? (column.dataType === 'integer' ? 1 : 'any') : undefined} value={value} placeholder="Enter value" onChange={e => update({ [field]: e.target.value })} />;
  }
  return <div className="edg-condition-controls">
    <label className="edg-condition-label" htmlFor={`${idPrefix}-operator`}>Condition</label>
    <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} id={`${idPrefix}-operator`} className="edg-condition-input" aria-label="Filter condition" value={draft.operator} onChange={e => {
      const operator = e.target.value as BsEnterpriseFilterOperator | '';
      onChange({ operator, value: operator && operatorValueCount(operator) ? draft.value : '', value2: operator && operatorValueCount(operator) === 2 ? draft.value2 : '' });
    }}>
      {allowNone && <option value="">{uiText("NoFilterCondition", "None — no condition")}</option>}
      {allowedOperatorsFor(column).map(op => {
        const { labelKey, label } = operatorDefinition(op);
        return <option key={op} value={op}>{uiText(labelKey, label)}</option>;
      })}
    </select>
    {count > 0 && <div className="edg-condition-values">
      {valueEditor(draft.value, 'value', 'First filter value')}
      {count === 2 && valueEditor(draft.value2, 'value2', 'Second filter value')}
    </div>}
  </div>;
}
