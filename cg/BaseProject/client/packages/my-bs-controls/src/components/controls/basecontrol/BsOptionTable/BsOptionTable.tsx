import './BsOptionTable.css';

/** Use "label" or "value" for the built-in row fields. Other keys come from cells. */
export interface BsOptionColumn {
  key: string;
  header: string;
  searchable?: boolean;
}

export type BsOptionCells = Readonly<Record<string, string | number | null | undefined>>;

interface OptionRow {
  value: string | number;
  label: string;
  cells?: BsOptionCells;
  disabled?: boolean;
}

function columnValue(row: OptionRow, key: string) {
  if (key === 'label') return row.label;
  if (key === 'value') return row.value;
  return row.cells?.[key];
}

export function matchesOption(row: OptionRow, term: string, columns?: readonly BsOptionColumn[]) {
  return row.label.toLocaleLowerCase().includes(term) || Boolean(columns?.some(column =>
    column.searchable && String(columnValue(row, column.key) ?? '').toLocaleLowerCase().includes(term)
  ));
}

interface TableProps<Row extends OptionRow> {
  id: string;
  label: string;
  columns: readonly BsOptionColumn[];
  groups: readonly { label?: string; rows: readonly Row[] }[];
  activeIndex: number;
  multiple?: boolean;
  isSelected: (row: Row) => boolean;
  onHighlight: (index: number) => void;
  onSelect: (row: Row) => void;
}

export const optionRowId = (tableId: string, index: number) => `${tableId}-item-${index}`;

export function scrollOptionIntoView(id: string) {
  document.getElementById(id)?.scrollIntoView?.({ block: 'nearest' });
}

export function BsOptionTable<Row extends OptionRow>({
  id, label, columns, groups, activeIndex, multiple, isSelected, onHighlight, onSelect,
}: TableProps<Row>) {
  let index = 0;
  return (
    <table id={id} role="grid" aria-label={label} aria-multiselectable={multiple || undefined}
      className="bs-option-table">
      <thead><tr>
        {multiple && <th scope="col"><span className="bs-option-table-sr-only">Selected</span></th>}
        {columns.map(column => <th key={column.key} scope="col">{column.header}</th>)}
      </tr></thead>
      {groups.map((group, groupIndex) => (
        <tbody key={groupIndex} aria-label={group.label}>
          {group.label && <tr aria-hidden="true" className="bs-option-table-group">
            <td colSpan={columns.length + Number(Boolean(multiple))}>{group.label}</td>
          </tr>}
          {group.rows.map(row => {
            const rowIndex = index++;
            const selected = isSelected(row);
            return <tr key={rowIndex} id={optionRowId(id, rowIndex)}
              aria-selected={selected} aria-disabled={row.disabled || undefined}
              data-active={rowIndex === activeIndex || undefined}
              onMouseEnter={() => { if (!row.disabled) onHighlight(rowIndex); }}
              onMouseDown={event => event.preventDefault()}
              onClick={() => { if (!row.disabled) onSelect(row); }}>
              {multiple && <td aria-hidden="true">{selected ? '✓' : ''}</td>}
              {columns.map(column => <td key={column.key}>{columnValue(row, column.key)}</td>)}
            </tr>;
          })}
        </tbody>
      ))}
    </table>
  );
}
