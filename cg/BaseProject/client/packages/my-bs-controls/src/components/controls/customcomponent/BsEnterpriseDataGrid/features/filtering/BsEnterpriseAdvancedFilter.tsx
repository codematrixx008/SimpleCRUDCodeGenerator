import { BS_INTERNAL_AUTO_COMPLETE } from '../../../../basecontrol/BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../../../localization/BsMessagesProvider';
import { useState, type ReactNode } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { isFilterGroup, type BsEnterpriseColumnConfig, type BsEnterpriseFilterGroup, type BsEnterpriseFilterRule } from '../../core/types';
import { BsEnterpriseConditionControls } from './BsEnterpriseConditionControls';
import { defaultOperatorFor, isValidCondition } from './FilterTypeRegistry';
import './BsEnterpriseAdvancedFilter.css';
const newRule = (column: BsEnterpriseColumnConfig): BsEnterpriseFilterRule => ({ id: `rule-${Date.now()}-${Math.random().toString(16).slice(2)}`, columnId: column.id, operator: defaultOperatorFor(column.dataType), value: '' });
const newGroup = (): BsEnterpriseFilterGroup => ({ id: `group-${Date.now()}-${Math.random().toString(16).slice(2)}`, combinator: 'or', rules: [] });
interface Props { columns: BsEnterpriseColumnConfig[]; value: BsEnterpriseFilterGroup; onApply: (group: BsEnterpriseFilterGroup) => void; onClose: () => void }
export function BsEnterpriseAdvancedFilter({ columns, value, onApply, onClose }: Props) {
  const uiText = useBsMessages();
  const [draft, setDraft] = useState<BsEnterpriseFilterGroup>(() => structuredClone(value));
  const validGroup = (group: BsEnterpriseFilterGroup): boolean => group.rules.every(item => isFilterGroup(item)
    ? validGroup(item)
    : !!columns.find(column => column.id === item.columnId && isValidCondition(item, column)));
  function editGroup(group: BsEnterpriseFilterGroup, id: string, update: (g: BsEnterpriseFilterGroup) => BsEnterpriseFilterGroup): BsEnterpriseFilterGroup {
    if (group.id === id) return update(group);
    return { ...group, rules: group.rules.map(item => isFilterGroup(item) ? editGroup(item, id, update) : item) };
  }
  const mutate = (id: string, fn: (g: BsEnterpriseFilterGroup) => BsEnterpriseFilterGroup) => setDraft(previous => editGroup(previous, id, fn));
  const renderGroup = (group: BsEnterpriseFilterGroup, depth = 0): ReactNode => <fieldset key={group.id} className="edg-advanced-group">
    <legend><select autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label="Group operator" value={group.combinator} onChange={e => mutate(group.id, g => ({ ...g, combinator: e.target.value as 'and' | 'or' }))}><option value="and">AND — match all</option><option value="or">OR — match any</option></select></legend>
    {group.rules.map(item => isFilterGroup(item) ? <div key={item.id} className="edg-advanced-nested">{renderGroup(item, depth + 1)}<button type="button" onClick={() => mutate(group.id, g => ({ ...g, rules: g.rules.filter(rule => rule.id !== item.id) }))} aria-label="Remove group"><Trash2 size={15}/></button></div> : <BsEnterpriseRuleEditor key={item.id} rule={item} columns={columns} onUpdate={next => mutate(group.id, g => ({ ...g, rules: g.rules.map(rule => rule.id === item.id ? next : rule) }))} onRemove={() => mutate(group.id, g => ({ ...g, rules: g.rules.filter(rule => rule.id !== item.id) }))}/>)}
    <div className="edg-advanced-buttons"><button type="button" onClick={() => mutate(group.id, g => ({ ...g, rules: [...g.rules, newRule(columns[0])] }))}><Plus size={14}/> {uiText("AddCondition", "Add condition")}</button>{depth < 3 && <button type="button" onClick={() => mutate(group.id, g => ({ ...g, rules: [...g.rules, newGroup()] }))}><Plus size={14}/> {uiText("AddGroup", "Add group")}</button>}</div>
  </fieldset>;
  return <div className="edg-modal-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div className="edg-advanced-dialog" role="dialog" aria-modal="true" aria-label="Advanced Filters">
    <header><strong>Advanced Filters</strong><button onClick={onClose} aria-label={uiText("Close", "Close")}><X size={18}/></button></header>
    <div className="edg-advanced-content"><p>Build conditional filters. Groups can use AND or OR and may be nested.</p>{columns.length > 0 ? renderGroup(draft) : <p>No filterable columns.</p>}</div>
    <footer><button onClick={() => setDraft({ id: 'root', combinator: 'and', rules: [] })}>Clear conditions</button><span/><button onClick={onClose}>{uiText("Cancel", "Cancel")}</button><button className="edg-primary" disabled={!validGroup(draft)} title={!validGroup(draft) ? "Complete all condition values" : "Apply filters"} onClick={() => { onApply(draft); onClose(); }}>Apply Filters</button></footer>
  </div></div>;
}
function BsEnterpriseRuleEditor({ rule, columns, onUpdate, onRemove }: { rule: BsEnterpriseFilterRule; columns: BsEnterpriseColumnConfig[]; onUpdate: (r: BsEnterpriseFilterRule) => void; onRemove: () => void }) {
  const column = columns.find(c => c.id === rule.columnId);
  if (!column) return null;
  return <div className="edg-rule">
    <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label="Filter column" value={rule.columnId} onChange={e => {
      const next = columns.find(c => c.id === e.target.value);
      if (next) onUpdate({ ...rule, columnId: next.id, operator: defaultOperatorFor(next.dataType), value: '', value2: '' });
    }}>{columns.map(c => <option key={c.id} value={c.id}>{c.headerName}</option>)}</select>
    <BsEnterpriseConditionControls column={column} idPrefix={`edg-advanced-${rule.id}`} draft={{ operator: rule.operator, value: rule.value ?? '', value2: rule.value2 ?? '' }} onChange={next => {
      if (next.operator) onUpdate({ ...rule, operator: next.operator, value: next.value, value2: next.value2 });
    }}/>
    <button type="button" onClick={onRemove} aria-label="Remove condition"><Trash2 size={16}/></button>
  </div>;
}
