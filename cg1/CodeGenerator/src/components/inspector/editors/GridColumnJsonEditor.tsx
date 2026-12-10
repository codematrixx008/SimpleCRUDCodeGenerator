import type { DesignerGridColumn } from '../../../models/designer/DesignerDocument';
import { isGridOption, patchGridFormat, readGridFormat, readGridOptions, writeGridOptions } from '../../../model/designerGridJson';
import { Panel, Row } from '../shared';

interface Props {
  column: DesignerGridColumn;
  onChange: (patch: Partial<DesignerGridColumn>) => void;
}

const formatChoices = [
  { key: 'date', label: 'Date format', values: ['default', 'dmy', 'mdy', 'iso'] },
  { key: 'time', label: 'Time format', values: ['default', '24h', '12h'] },
  { key: 'align', label: 'Format alignment', values: ['left', 'center', 'right'] },
] as const;

/** Visual editors for the actual target GridId runtime shapes. Unknown members survive edits. */
export default function GridColumnJsonEditor({ column, onChange }: Props) {
  const format = readGridFormat(column.FormatJson);
  const options = readGridOptions(column.OptionsJson);
  const saveFormat = (key: string, value: string | number | undefined) =>
    onChange({ FormatJson: patchGridFormat(column.FormatJson, key, value) });
  const saveOptions = (rows: readonly unknown[]) => onChange({ OptionsJson: writeGridOptions(rows) });
  const text = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value) : '';

  return (
    <>
      <Panel title="Column formatting">
        {format === null ? <div role="alert">Existing format retained; unsupported shape.</div> : <>
          {formatChoices.map(({ key, label, values }) => {
            const current = text(format[key]);
            return <Row key={key} label={label}>
              <select className="select" aria-label={label} value={current}
                onChange={(event) => saveFormat(key, event.target.value || undefined)}>
                <option value="">Application default</option>
                {current && !values.some((value) => value === current) && <option value={current}>{current}</option>}
                {values.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </Row>;
          })}
          {(['locale', 'currency', 'timeZone'] as const).map((key) => <Row key={key}
            label={key === 'timeZone' ? 'Time zone' : key === 'locale' ? 'Locale' : 'Currency'}>
            <input className="text-input" aria-label={`Grid format ${key}`} value={text(format[key])}
              onChange={(event) => saveFormat(key, event.target.value || undefined)} />
          </Row>)}
          <Row label="Fraction digits">
            <input className="text-input" type="number" min={0} max={20} aria-label="Grid fraction digits"
              value={text(format.fractionDigits)} onChange={(event) => {
                const raw = event.target.value;
                const value = Number(raw);
                if (!raw || (Number.isInteger(value) && value >= 0 && value <= 20)) saveFormat('fractionDigits', raw ? value : undefined);
              }} />
          </Row>
        </>}
      </Panel>
      <Panel title="Grid display options">
        {options === null ? <div role="alert">Existing options retained; unsupported shape.</div> : <>
          {options.map((option, index) => isGridOption(option) ? (
            <div key={index}>
              <Row label="Value">
                <input className="text-input" aria-label={`Grid option ${index + 1} value`}
                  type={typeof option.value === 'number' ? 'number' : 'text'} value={option.value}
                  onChange={(event) => {
                    const raw = event.target.value;
                    const value = typeof option.value === 'number' ? Number(raw) : raw;
                    if (typeof value === 'number' && (!raw || !Number.isFinite(value))) return;
                    saveOptions(options.map((item, i) => i === index ? { ...option, value } : item));
                  }} />
              </Row>
              <Row label="Label">
                <input className="text-input" aria-label={`Grid option ${index + 1} label`} value={option.label}
                  onChange={(event) => saveOptions(options.map((item, i) => i === index ? { ...option, label: event.target.value } : item))} />
              </Row>
              <button type="button" className="btn sm" onClick={() => saveOptions(options.filter((_, i) => i !== index))}>Remove option</button>
            </div>
          ) : <div key={index} className="muted small">Existing option {index + 1} retained.</div>)}
          <div className="btn-group">
            <button type="button" className="btn sm" onClick={() => saveOptions([...options, { value: '', label: '' }])}>Add text option</button>
            <button type="button" className="btn sm" onClick={() => saveOptions([...options, { value: 0, label: '' }])}>Add numeric option</button>
          </div>
        </>}
      </Panel>
    </>
  );
}
