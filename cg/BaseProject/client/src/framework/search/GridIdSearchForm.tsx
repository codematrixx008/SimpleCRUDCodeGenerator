import { BsInputControl } from 'my-bs-controls';
import { BsDropdownControl } from 'my-bs-controls';
import { BsButtonControl } from 'my-bs-controls';
import { useBsMessages } from 'my-bs-controls';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { BsSearchFormProps } from 'my-bs-controls';
import type { BsGridChooserMetadata } from 'my-bs-controls/enterprise-grid';
import type { NumericFilterGroup, NumericFilterRule } from '../../../packages/grid-query-core/src/index.mjs';

// #region 01 - Metadata provided by the host, not a hardcoded table list
const SearchMetadata = createContext<BsGridChooserMetadata | null>(null);

export function GridIdSearchMetadataProvider({
  metadata,
  children,
}: {
  metadata: BsGridChooserMetadata;
  children: ReactNode;
}) {
  return <SearchMetadata.Provider value={metadata}>{children}</SearchMetadata.Provider>;
}

function defaultGroup(): NumericFilterGroup {
  return { Id: 'search-root', Combinator: 'and', Rules: [] };
}

function readGroup(value: Record<string, string>, gridId: number): NumericFilterGroup {
  try {
    const parsed = JSON.parse(value.expression ?? '') as {
      GridId: number;
      Advanced: NumericFilterGroup;
    };
    return parsed.GridId === gridId && Array.isArray(parsed.Advanced?.Rules)
      ? parsed.Advanced
      : defaultGroup();
  } catch {
    return defaultGroup();
  }
}

function operatorsFor(dataType: string): string[] {
  const empty = ['isEmpty', 'isNotEmpty'];
  switch (dataType) {
    case 'integer':
    case 'decimal':
      return ['equals', 'notEquals', 'gt', 'gte', 'lt', 'lte', 'between', 'notBetween', ...empty];
    case 'boolean':
      return ['isTrue', 'isFalse', 'equals', 'notEquals', ...empty];
    case 'date':
      return ['equals', 'notEquals', 'gt', 'gte', 'lt', 'lte', 'between', 'notBetween',
        'today', 'yesterday', 'tomorrow', 'thisWeek', 'lastWeek', 'thisMonth',
        'lastMonth', 'thisYear', 'lastYear', ...empty];
    default:
      return ['contains', 'notContains', 'equals', 'notEquals', 'startsWith', 'endsWith', ...empty];
  }
}

const noValue = new Set([
  'isEmpty', 'isNotEmpty', 'isTrue', 'isFalse', 'today', 'yesterday',
  'tomorrow', 'thisWeek', 'lastWeek', 'thisMonth', 'lastMonth', 'thisYear', 'lastYear',
]);
// #endregion

/** Search uses the approved GridSources/ColumnIds. It does not replace the Grid's filter UI. */
export default function GridIdSearchForm({ value, onChange, disabled }: BsSearchFormProps) {
  const uiText = useBsMessages();
  const metadata = useContext(SearchMetadata);
  if (!metadata) throw Error('Grid search metadata is required');
  const [activeTableId, setActiveTableId] = useState(metadata.Tables[0]?.TableId ?? 0);
  const table = metadata.Tables.find(item => item.TableId === activeTableId) ?? metadata.Tables[0];
  const eligible = table?.Columns.filter(column => !column.IsRowId) ?? [];
  const [columnId, setColumnId] = useState<number | null>(null);
  const selected = eligible.find(column => column.ColumnId === columnId) ?? eligible[0];
  const operators = useMemo(() => operatorsFor(selected?.DataType ?? 'text'), [selected?.DataType]);
  const [operator, setOperator] = useState('');
  const [firstValue, setFirstValue] = useState('');
  const [secondValue, setSecondValue] = useState('');
  const [validation, setValidation] = useState('');
  const group = readGroup(value, metadata.GridId);
  const actualOperator = operators.includes(operator) ? operator : operators[0];

  // #region 02 - Draft rule editing and combined conditions
  const update = (next: NumericFilterGroup) => {
    onChange({ expression: JSON.stringify({ GridId: metadata.GridId, Advanced: next }) });
    setValidation('');
  };

  const addCondition = () => {
    if (!selected) return;
    if (!noValue.has(actualOperator) && !firstValue.trim()) {
      setValidation(uiText('EnterConditionValue', 'Enter a condition value'));
      return;
    }
    if (['between', 'notBetween'].includes(actualOperator) && !secondValue.trim()) {
      setValidation(uiText('EnterBothRangeValues', 'Enter both range values'));
      return;
    }
    const rule: NumericFilterRule = {
      Id: `search-${Date.now()}-${group.Rules.length}`,
      ColumnId: selected.ColumnId,
      Operator: actualOperator,
      ...(noValue.has(actualOperator) ? {} : { Value: firstValue.trim() }),
      ...(['between', 'notBetween'].includes(actualOperator)
        ? { Value2: secondValue.trim() }
        : {}),
    };
    update({ ...group, Rules: [...group.Rules, rule] });
    setFirstValue('');
    setSecondValue('');
  };
  // #endregion

  return (
    <div className="pts-grid-search-form">
      <div className="pts-grid-search-panes">
        <nav className="pts-grid-search-tables" aria-label={uiText('AvailableSearchTables', 'Available search tables')}>
          <strong>{uiText('AvailableTables', 'Available Tables')}</strong>
          {metadata.Tables.map(item => (
            <BsButtonControl variant="secondary"
              type="button"
              key={item.TableId}
              disabled={disabled}
              className={item.TableId === activeTableId ? 'is-active' : ''}
              aria-pressed={item.TableId === activeTableId}
              onClick={() => {
                setActiveTableId(item.TableId);
                setColumnId(null);
                setOperator('');
              }}
            >
              {item.TableLabel ?? item.TableName}
              <small>{item.Columns.filter(column => !column.IsRowId).length}</small>
            </BsButtonControl>
          ))}
        </nav>
        <section className="pts-grid-search-editor" aria-label={uiText('SearchCondition', 'Search condition')}>
          <strong>{table?.TableLabel ?? table?.TableName} {uiText("Columns", "Columns")}</strong>
          <BsDropdownControl value={String(selected?.ColumnId ?? '')} disabled={disabled || !eligible.length} onChange={value => { setColumnId(Number(String(value))); setOperator(''); }} label={String(uiText("Column", "Column"))} clearable={false} options={eligible.map(field => (
                ({ value: String(field.ColumnId), label: String(field.ColumnHeader) + "(" + String(field.ColumnId) + ")" })
              ))} />
          <BsDropdownControl value={actualOperator} disabled={disabled || !selected} onChange={value => setOperator(String(value))} label={"Condition"} clearable={false} options={operators.map(item => ({ value: item, label: String(item) }))} />
          {!noValue.has(actualOperator) && (
            <label>
              {uiText("Value", "Value")}
              <BsInputControl value={firstValue} disabled={disabled} onChange={event => setFirstValue(event.target.value)}
                type={selected?.DataType === 'date' ? 'date' : 'text'} />
            </label>
          )}
          {['between', 'notBetween'].includes(actualOperator) && (
            <label>
              {uiText('SecondValue', 'Second value')}
              <BsInputControl value={secondValue} disabled={disabled} onChange={event => setSecondValue(event.target.value)}
                type={selected?.DataType === 'date' ? 'date' : 'text'} />
            </label>
          )}
          <BsButtonControl variant="secondary" type="button" disabled={disabled || !selected} onClick={addCondition}>
            {uiText('AddCondition', 'Add Condition')}
          </BsButtonControl>
          {validation && <span role="alert" className="bs-search-error">{validation}</span>}
        </section>
      </div>
      <section className="pts-grid-search-summary" aria-label={uiText('DraftSearchConditions', 'Draft search conditions')}>
        <div className="pts-grid-search-summary-heading">
          <strong>{uiText('SearchConditions', 'Search conditions')} ({group.Rules.length})</strong>
          <BsDropdownControl disabled={disabled} value={group.Combinator} onChange={value => update({ ...group, Combinator: String(value) as 'and' | 'or' })} label={"Combine with"} clearable={false} options={[({ value: "and", label: "AND" }),({ value: "or", label: "OR" })]} />
        </div>
        {group.Rules.length === 0 && <p>{uiText('AddRegisteredCondition', 'Add a condition to search by a registered ColumnId.')}</p>}
        {group.Rules.map((item, index) => {
          if ('Rules' in item) return null;
          const tableFor = metadata.Tables.find(source => source.Columns.some(field => field.ColumnId === item.ColumnId));
          const field = tableFor?.Columns.find(column => column.ColumnId === item.ColumnId);
          return (
            <div className="pts-grid-search-rule" key={item.Id}>
              <span>
                {tableFor?.TableLabel ?? tableFor?.TableName} · {field?.ColumnHeader ?? item.ColumnId}
                {' — '}{item.Operator}{item.Value !== undefined ? ` ${item.Value}` : ''}
                {item.Value2 !== undefined ? ` – ${item.Value2}` : ''}
              </span>
              <BsButtonControl variant="secondary" type="button" aria-label={uiText('RemoveCondition', 'Remove condition {{count}}', { count: index + 1 })} disabled={disabled}
                onClick={() => update({ ...group, Rules: group.Rules.filter((_, i) => i !== index) })}>
                {uiText("Remove", "Remove")}
              </BsButtonControl>
            </div>
          );
        })}
      </section>
    </div>
  );
}
