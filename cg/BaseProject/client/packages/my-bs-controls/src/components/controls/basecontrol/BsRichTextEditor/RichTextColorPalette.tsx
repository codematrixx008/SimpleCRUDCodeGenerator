import { BS_INTERNAL_AUTO_COMPLETE } from '../BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useState, type KeyboardEvent } from 'react';
import { Check, RotateCcw } from 'lucide-react';

function hexColor(value: string): string | undefined {
  const hex = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(hex)) return hex;
  if (/^#[0-9a-f]{3}$/.test(hex)) return '#' + [...hex.slice(1)].map(char => char + char).join('');
  const rgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(hex);
  if (rgb && rgb.slice(1).every(number => Number(number) <= 255)) return '#' + rgb.slice(1).map(number => Number(number).toString(16).padStart(2, '0')).join('');
}

const bases = ['#ff0000', '#ff8000', '#ffff00', '#00c000', '#00c8c8', '#0080ff', '#0000ff', '#8000ff', '#c000c0', '#e04080'];
const grays = ['#000000', '#333333', '#555555', '#777777', '#999999', '#bbbbbb', '#dddddd', '#eeeeee', '#f5f5f5', '#ffffff'];
function shade(color: string, amount: number) {
  return '#' + [1, 3, 5].map(offset => {
    const value = parseInt(color.slice(offset, offset + 2), 16);
    const mixed = amount >= 0 ? value + (255 - value) * amount : value * (1 + amount);
    return Math.round(mixed).toString(16).padStart(2, '0');
  }).join('');
}
const spectrum = [...grays, ...bases, ...[0.8, 0.6, 0.35, -0.25, -0.5, -0.7].flatMap(amount => bases.map(color => shade(color, amount)))];
const themes = ['#000000', '#ffffff', '#3b82f6', '#ef4444', '#eab308', '#22a559', '#f97316', '#2db6ba'];

export function RichTextColorPalette({ label, selected, colors, recent, remember, onApply }: {
  label: string; selected: string; colors?: readonly string[]; recent: readonly string[];
  remember: (value: string) => void; onApply: (value: string) => void;
}) {
  const uiText = useBsMessages();
  const [draft, setDraft] = useState(hexColor(selected) ?? '#175cd3');
  const [error, setError] = useState('');
  const active = hexColor(selected);
  const supplied = colors?.map(hexColor).filter((color): color is string => Boolean(color));
  function choose(value: string) { remember(value); onApply(value); }
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
    const current = buttons.indexOf(event.target as HTMLButtonElement);
    if (current < 0) return;
    event.preventDefault();
    event.stopPropagation();
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowDown' ? 10 : -10;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (current + offset + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }
  function grid(values: readonly string[], name: string) {
    return <div className="bs-rte-color-grid" role="group" aria-label={name} onKeyDown={keyboard}>
      {values.map((value, index) => <button key={value + index} type="button" className="bs-rte-color-cell"
        aria-label={value.toUpperCase()} aria-pressed={active === value} title={value.toUpperCase()}
        style={{ backgroundColor: value, color: [1, 3, 5].reduce((sum, offset) => sum + parseInt(value.slice(offset, offset + 2), 16), 0) > 390 ? '#111111' : '#ffffff' }}
        onMouseDown={event => event.preventDefault()} onClick={() => choose(value)}>
        {active === value && <Check size={14} aria-hidden="true" />}
      </button>)}
    </div>;
  }
  return <div className="bs-rte-color-palette" role="group" aria-label={label + ' palette'}>
    <button type="button" className="bs-rte-color-reset" onMouseDown={event => event.preventDefault()} onClick={() => onApply('default')}>
      <RotateCcw size={15} aria-hidden="true" /> {uiText("Reset", "Reset")}
    </button>
    {grid(spectrum, 'Standard colors')}
    <span className="bs-rte-color-heading">Theme colors</span>
    {grid(supplied?.length ? supplied : themes, 'Theme colors')}
    {recent.length > 0 && <><span className="bs-rte-color-heading">Recent colors</span>{grid(recent, 'Recent colors')}</>}
    <div className="bs-rte-color-custom">
      <label>Custom color<input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="color" aria-label="Custom color chooser" value={hexColor(draft) ?? '#175cd3'}
        onChange={event => { setDraft(event.target.value); setError(''); }} /></label>
      <label>HEX<input autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label="HEX color" value={draft} maxLength={7} onChange={event => { setDraft(event.target.value); setError(''); }} /></label>
      <button type="button" onClick={() => {
        const value = hexColor(draft);
        if (!value) { setError('Enter a HEX color such as #175CD3.'); return; }
        choose(value);
      }}>Apply color</button>
    </div>
    {error && <div role="alert">{error}</div>}
  </div>;
}
