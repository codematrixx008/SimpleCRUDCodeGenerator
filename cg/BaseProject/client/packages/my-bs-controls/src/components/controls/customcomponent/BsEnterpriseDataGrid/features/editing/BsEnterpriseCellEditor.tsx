import { BS_INTERNAL_AUTO_COMPLETE } from '../../../../basecontrol/BsCommon/BsAutoComplete';
import { BsNumberInputControl } from '../../../../basecontrol/BsNumberInputControl/BsNumberInputControl';
import type { NumericAlignment } from '../../../../shared/temporalFormatting';
import { BsTemporalInput } from '../../../../basecontrol/BsDateTimeInputControl/BsTemporalInput';
import { useEffect, useRef, useState, type RefObject, type KeyboardEvent } from 'react';
import type { BsEnterpriseColumnConfig } from '../../core/types';
import { asNumber } from '../../core/valueTypes';
import './BsEnterpriseCellEditor.css';

export function BsEnterpriseCellEditor({ column, value, onSave, onCancel, align }: { column: BsEnterpriseColumnConfig; align?: NumericAlignment; value: unknown; onSave: (v: unknown) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(String(value ?? ''));
  const draftValid = useRef(true);
  const ref = useRef<HTMLInputElement | HTMLSelectElement>(null);
  useEffect(() => { ref.current?.focus(); if (ref.current instanceof HTMLInputElement && ref.current.type === 'text') ref.current.select(); }, []);
  const dataType = column.dataType;
  const isMoney = dataType === 'currency' || column.valueKind === 'currency';
  const inputType = dataType === 'date' ? 'date' : dataType === 'time' ? 'time' :
    dataType === 'datetime' ? 'datetime-local' : dataType === 'email' ? 'email' : dataType === 'url' ? 'url' :
      ['number', 'integer', 'float', 'decimal', 'currency', 'percent'].includes(dataType ?? '') ? 'number' : 'text';
  const isTemporal = dataType === 'date' || dataType === 'time' || dataType === 'datetime';
  const commit = () => {
    if (!draftValid.current) return;
    if (dataType === 'boolean') { onSave(draft === 'true'); return; }
    if (isMoney || ['number', 'integer', 'float', 'percent'].includes(dataType ?? '')) {
      const parsed = asNumber(draft);
      if (!Number.isFinite(parsed) || (dataType === 'integer' && !Number.isInteger(parsed))) return;
      onSave(parsed);
      return;
    }
    // Decimal values remain base-10 strings to preserve user-entered scale.
    onSave(draft);
  };
  const keyHandler = (event: KeyboardEvent) => {
    if (event.key === 'Enter') { event.preventDefault(); commit(); }
    if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
  };
  return <span className="edg-editor" onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
    {column.choices || dataType === 'boolean' || dataType === 'select'
      ? <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} ref={ref as RefObject<HTMLSelectElement>} value={draft} onChange={e => setDraft(e.target.value)}
          onKeyDown={keyHandler} onBlur={commit}>
          {(column.choiceOptions?.length ? column.choiceOptions.map(x=>({value:String(x.value),label:x.label})) : (column.choices ?? ['true','false']).map(v=>({value:v,label:v === 'true' ? 'Yes' : v === 'false' ? 'No' : v}))).map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
        </select>
      : isTemporal
      ? <BsTemporalInput autoComplete={BS_INTERNAL_AUTO_COMPLETE} ref={ref as RefObject<HTMLInputElement>} kind={dataType} value={draft}
          aria-label={column.headerName} format={column.format}
          valueKind={column.valueKind === 'localDateTime' ? 'localDateTime' : 'instant'}
          onValueChange={next => { draftValid.current = true; setDraft(next); }}
          onInvalidInput={() => { draftValid.current = false; }}
          onKeyDown={keyHandler}
          onBlur={event => {
            if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) commit();
          }}/>
      : isMoney
      ? <BsNumberInputControl autoComplete={BS_INTERNAL_AUTO_COMPLETE} ref={ref as RefObject<HTMLInputElement>} value={draft} valueKind="currency"
          align={align} format={column.format} precision={2} aria-label={column.headerName}
          onValueChange={next => { draftValid.current = true; setDraft(String(next ?? '')); }}
          onInvalidInput={() => { draftValid.current = false; }}
          onKeyDown={keyHandler} onBlur={commit} />
      : <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} ref={ref as RefObject<HTMLInputElement>} type={inputType} value={draft}
          style={{ textAlign: align }}
          min={column.validationRules?.min} max={column.validationRules?.max}
          step={dataType === 'integer' ? '1' : dataType === 'decimal' ? '0.01' : inputType === 'number' ? 'any' : undefined}
          onChange={e => setDraft(e.target.value)} onKeyDown={keyHandler} onBlur={commit}/>}
  </span>;
}
