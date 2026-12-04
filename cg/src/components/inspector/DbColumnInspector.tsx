import type { TableColumn, TableSchemaItem } from '../../types/model';
import { Panel, Row } from './shared';
import { controlLabel } from '../../workspace/columnOptions';

interface DbColumnInspectorProps {
  table: TableSchemaItem;
  column: TableColumn;
}

/** Read-only properties for a column selected in the left DbColumn list. */
export default function DbColumnInspector({ table, column }: DbColumnInspectorProps) {
  return (
    <>
      <Panel title="DbColumn properties">
        <Row label="Table ID"><span className="readonly-value">{table.id}</span></Row>
        <Row label="Column ID"><span className="readonly-value">{column.id}</span></Row>
        <Row label="Field"><span className="readonly-value">{column.metadata?.fieldName ?? column.name}</span></Row>
        <Row label="Control Type"><span className="readonly-value">{controlLabel(column.metadata?.controlType ?? null)}</span></Row>
        <Row label="Required"><span className="readonly-value">{column.metadata?.isRequired === true ? 'Yes' : 'No / unspecified'}</span></Row>
        <Row label="Table"><span className="readonly-value">{table.name}</span></Row>
        <Row label="Label"><span className="readonly-value">{column.label}</span></Row>
        <Row label="Type"><span className="readonly-value">{column.type || 'text'}</span></Row>
      </Panel>
    </>
  );
}
