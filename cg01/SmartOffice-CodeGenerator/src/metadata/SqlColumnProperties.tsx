import type { AppColumn } from '../models/AppColumn';
import { sqlTypesByLogicalType, auditRoles, auditRoleSettings, patchAuditRole, generationStorageReview } from '../model/sqlColumnProperties';
import { Field, Section } from '../workspace/WorkspaceControls';

// Tri-state values distinguish unconfigured legacy rows from an explicit No.
function SqlFlag({ value, onChange }: { value: boolean | null | undefined; onChange: (value: boolean | null) => void }) {
  return <select value={value == null ? '' : value ? 'yes' : 'no'} onChange={e => onChange(e.target.value === '' ? null : e.target.value === 'yes')}>
    <option value="">Not set</option><option value="yes">Yes</option><option value="no">No</option>
  </select>;
}
export function SqlColumnProperties({ column, onChange }: { column: AppColumn; onChange: (patch: Partial<AppColumn>) => void }) {
  const types = sqlTypesByLogicalType[column.dataType] ?? [];
  const audit = auditRoleSettings(column);
  const review = generationStorageReview(column);
  return <Section title="SQL Properties">
    {review.length > 0 && <div role="note" className="ws-field"><strong>Generation metadata review</strong><span>Table {column.tableId}, Column {column.columnId}</span>{review.map(message => <span key={message}>{message}</span>)}</div>}
    <Field label="SQL Data Type"><select value={column.sqlDataType ?? ''} onChange={e => onChange({ sqlDataType: e.target.value || null })}>
      <option value="">Not set</option>
      {column.sqlDataType && !types.includes(column.sqlDataType) && <option value={column.sqlDataType}>{column.sqlDataType} (review)</option>}
      {types.map(type => <option key={type} value={type}>{type}</option>)}
    </select></Field>
    <Field label="Allow SQL NULL"><SqlFlag value={column.sqlIsNullable} onChange={sqlIsNullable => onChange({ sqlIsNullable })} /></Field>
    <Field label="SQL Identity"><SqlFlag value={column.sqlIsIdentity} onChange={sqlIsIdentity => onChange({ sqlIsIdentity })} /></Field>
    <Field label="SQL Default Expression"><input value={column.sqlDefaultExpression ?? ''} maxLength={2000} onChange={e => onChange({ sqlDefaultExpression: e.target.value === '' ? null : e.target.value })} /></Field>
    <Field label="SQL Computed"><SqlFlag value={column.sqlIsComputed} onChange={sqlIsComputed => onChange({ sqlIsComputed })} /></Field>
    <Field label="SQL Computed Expression"><input value={column.sqlComputedExpression ?? ''} maxLength={2000} onChange={e => onChange({ sqlComputedExpression: e.target.value === '' ? null : e.target.value })} /></Field>
    <Field label="SQL RowVersion"><SqlFlag value={column.sqlIsRowVersion} onChange={sqlIsRowVersion => onChange({ sqlIsRowVersion })} /></Field>
    <Field label="SQL Scale"><input type="number" min={0} max={38} step={1} value={column.sqlScale ?? ''} onChange={e => onChange({ sqlScale: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
    <Field label="Audit Role"><select value={audit.value} disabled={!audit.editable} onChange={e => onChange(patchAuditRole(column, e.target.value))}>
      <option value="">None</option>
      {audit.value && !auditRoles.some(role => role === audit.value) && <option value={audit.value}>{audit.value} (review)</option>}
      {auditRoles.map(role => <option key={role} value={role}>{role}</option>)}
    </select></Field>
  </Section>;
}
