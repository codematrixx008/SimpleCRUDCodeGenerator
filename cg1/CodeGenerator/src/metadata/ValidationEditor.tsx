import { useEffect, useState } from 'react';
import { validationsApi } from '../api/validationsApi';
import { Icon } from '../components/ui/icons';
import { createRule, hasCanonicalLength, isCompatible, patchRules, validationValueType, visibleRules } from '../model/validationRules';
import type { AppColumn } from '../models/AppColumn';
import type { ParameterValue, ValidationRule, ValidatorDefinition, ValidatorParameter } from '../models/Validation';
import type { MetadataCatalog } from '../services/metadataService';
import { getApiFailure } from '../util/httpClient';

const parameterLabels: Record<string, string> = {
  min: 'Min', max: 'Max', length: 'Length', places: 'Places', multiple: 'Multiple',
  prefix: 'Prefix', suffix: 'Suffix', text: 'Text', pattern: 'Pattern', date: 'Date',
  minDate: 'From', maxDate: 'To', minAge: 'Min Age', maxAge: 'Max Age',
  otherColumnId: 'Column', targetTableId: 'Table', targetColumnId: 'Column',
};

function ParameterEditor({ parameter, rule, column, columns, catalog, onChange }: {
  parameter: ValidatorParameter;
  rule: ValidationRule;
  column: AppColumn;
  columns: AppColumn[];
  catalog: MetadataCatalog;
  onChange: (value: ParameterValue | undefined) => void;
}) {
  const { name, type } = parameter;
  const label = parameterLabels[name] ?? 'Value';
  const value = rule.Parameters[name] ?? '';
  const ariaLabel = `${rule.ValidationId} ${label}`;
  if (type === 'columnId' || name === 'targetTableId' || name === 'targetColumnId') {
    const options = name === 'targetTableId'
      ? catalog.tables.map((table) => ({ id: table.tableId, label: table.tableName }))
      : (type === 'columnId' ? columns.filter((item) => item.columnId !== column.columnId && item.columnId > 0 && validationValueType(item) === validationValueType(column))
        : catalog.columns.filter((item) => item.tableId === Number(rule.Parameters.targetTableId ?? column.tableId)))
        .map((item) => ({ id: item.columnId, label: item.columnName }));
    return <label className="ws-rule-param"><span>{label}</span><select aria-label={ariaLabel} value={value} onChange={(event) => {
      const next = event.target.value;
      onChange(next ? type === 'columnId' ? Number(next) : next : undefined);
    }}><option value="">Select {label.toLowerCase()}</option>{options.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>;
  }
  const date = ['date', 'minDate', 'maxDate'].includes(name);
  return <label className={`ws-rule-param${type === 'number' ? ' numeric' : date ? ' date' : ''}`}><span>{label}</span><input
    aria-label={ariaLabel}
    type={type === 'number' ? 'number' : date ? 'date' : 'text'}
    step={type === 'number' ? 'any' : undefined}
    value={value}
    onChange={(event) => {
      const next = event.target.value;
      if (type === 'number') {
        // Canonical length is represented by the column itself. Use Delete to remove it.
        if (!next && rule.ValidationId === 'maxLength' && hasCanonicalLength(column)) return;
        onChange(next && Number.isFinite(event.target.valueAsNumber) ? event.target.valueAsNumber : undefined);
      } else onChange(next || undefined);
    }}
  /></label>;
}

export function ValidationEditor({ column, columns, catalog, onChange }: {
  column: AppColumn;
  columns: AppColumn[];
  catalog: MetadataCatalog;
  onChange: (patch: Partial<AppColumn>) => void;
}) {
  const [definitions, setDefinitions] = useState<ValidatorDefinition[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [adding, setAdding] = useState(false);
  const [newRule, setNewRule] = useState('');
  const [newMaximum, setNewMaximum] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    validationsApi.getCatalog(controller.signal).then((result) => {
      if (!controller.signal.aborted) setDefinitions(result.validators);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(getApiFailure(failure).message);
    });
    return () => controller.abort();
  }, [attempt]);
  let rules: ValidationRule[] = [];
  let settingsError = '';
  try { rules = visibleRules(column); }
  catch (failure) { settingsError = failure instanceof Error ? failure.message : 'Invalid validation settings.'; }
  const compatible = (definitions ?? []).filter((definition) => isCompatible(column, definition));
  const available = compatible.filter((definition) => !rules.some((rule) => rule.ValidationId === definition.validationId));
  const replace = (index: number, rule: ValidationRule) => onChange(patchRules(column, rules.map((item, i) => i === index ? rule : item)));
  const canonicalMax = newRule === 'maxLength' && hasCanonicalLength(column);
  const validMaximum = newMaximum !== '' && Number.isInteger(Number(newMaximum)) && Number(newMaximum) >= 0 && Number(newMaximum) <= 2147483647;
  const choose = (id: string) => {
    const definition = available.find((item) => item.validationId === id);
    if (!definition) return;
    if (canonicalMax && !validMaximum) return;
    const rule = createRule(definition);
    if (canonicalMax) rule.Parameters.max = Number(newMaximum);
    onChange(patchRules(column, [...rules, rule]));
    setAdding(false);
    setNewRule('');
  };
  return (
    <section className="ws-validation" role="tabpanel" id="column-panel-validation" aria-labelledby="column-tab-validation">
      <div className="ws-tools ws-validation-tools">
        <h2>Validation Rules</h2>
        <button className="btn" disabled={!definitions || !available.length || !!settingsError} onClick={() => { setAdding(!adding); setNewRule(available[0]?.validationId ?? ''); setNewMaximum(''); }}><Icon name="plus" /> Add Rule</button>
      </div>
      {settingsError ? <p role="alert" className="ws-error">{settingsError}</p> : error ? <div className="ws-tools"><span className="ws-error" role="alert">{error}</span><button className="btn" onClick={() => setAttempt((n) => n + 1)}>Retry</button></div> : !definitions ? <p role="status">Loading validation rules…</p> : <>
        {adding && <div className="ws-tools ws-add-rule">
          <label className="ws-inline">Validator <select aria-label="New validator" value={newRule} onChange={(event) => setNewRule(event.target.value)}>{available.map((item) => <option key={item.validationId} value={item.validationId}>{item.label}</option>)}</select></label>
          {canonicalMax && <label className="ws-inline ws-new-max">Max <input aria-label="New maximum length" type="number" min={0} max={2147483647} step={1} value={newMaximum} onChange={(event) => setNewMaximum(event.target.value)} /></label>}
          <button className="btn primary" disabled={!available.some((item) => item.validationId === newRule) || (canonicalMax && !validMaximum)} onClick={() => choose(newRule)}>Add</button>
          <button className="btn" onClick={() => setAdding(false)}>Cancel</button>
        </div>}
        <div className="ws-grid-wrap"><table className="ws-grid ws-validation-grid">
          <thead><tr><th>On</th><th>Validator</th><th>Parameters</th><th>Actions</th></tr></thead>
          <tbody>{rules.map((rule, index) => {
            const definition = definitions.find((item) => item.validationId === rule.ValidationId);
            const options = compatible.filter((item) => item.validationId === rule.ValidationId ||
              (!rules.some((other) => other.ValidationId === item.validationId) &&
                !(item.validationId === 'maxLength' && hasCanonicalLength(column))));
            const compatibleRule = !!definition && isCompatible(column, definition);
            return <tr key={rule.ValidationId}>
              <td className="ws-check-cell"><input aria-label={`Enable ${definition?.label ?? 'existing rule'}`} type="checkbox" checked={rule.Enabled} disabled={!compatibleRule && !rule.Enabled} onChange={(event) => replace(index, { ...rule, Enabled: event.target.checked })} /></td>
              <td><select aria-label={`Validator ${index + 1}`} value={rule.ValidationId} onChange={(event) => {
                const next = definitions.find((item) => item.validationId === event.target.value);
                if (next) replace(index, { ...createRule(next), Enabled: rule.Enabled });
              }}>
                {!compatibleRule && <option value={rule.ValidationId}>{definition?.label ?? 'Existing rule'} (not applicable)</option>}
                {options.map((item) => <option key={item.validationId} value={item.validationId}>{item.label}</option>)}
              </select></td>
              <td><div className="ws-rule-params">{definition?.parameters.length ? definition.parameters.map((parameter) => <ParameterEditor key={parameter.name} {...{ parameter, rule, column, columns, catalog }} onChange={(value) => {
                const parameters = { ...rule.Parameters };
                if (value === undefined) delete parameters[parameter.name]; else parameters[parameter.name] = value;
                if (parameter.name === 'targetTableId') delete parameters.targetColumnId;
                replace(index, { ...rule, Parameters: parameters });
              }} />) : '—'}</div></td>
              <td><button className="icon-mini" aria-label={`Delete ${definition?.label ?? 'existing rule'}`} onClick={() => onChange(patchRules(column, rules.filter((_, i) => i !== index)))}><Icon name="trash" /></button></td>
            </tr>;
          })}</tbody>
        </table>{!rules.length && <p className="ws-empty">No validation rules.</p>}</div>
      </>}
    </section>
  );
}
