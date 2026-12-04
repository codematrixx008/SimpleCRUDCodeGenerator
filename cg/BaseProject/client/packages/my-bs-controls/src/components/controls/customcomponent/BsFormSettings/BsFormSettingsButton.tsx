import { BS_INTERNAL_AUTO_COMPLETE } from '../../basecontrol/BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Settings2 } from 'lucide-react';
export type BsFormLayout = 'existing' | 'horizontal' | 'vertical';
export type BsFormSize = 'existing' | 'xs' | 'sm' | 'md' | 'lg';
export type BsLabelWidth = 'existing' | 2 | 3 | 4 | 5 | 6;
export interface BsFormAppearance { layout: BsFormLayout; controlSize: BsFormSize; labelCol: BsLabelWidth; showErrorMessages: boolean }

interface Props { className?: string; triggerClassName?: string; persistenceHint?: string; defaults: BsFormAppearance; preferences: BsFormAppearance; onChange: (next: BsFormAppearance) => void }
export function BsFormSettingsButton({ preferences, onChange, defaults, persistenceHint, className = '', triggerClassName = 'bs-form-settings-trigger' }: Props) {
  const uiText = useBsMessages();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    const outside = (event: PointerEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('keydown', escape);
    document.addEventListener('pointerdown', outside);
    return () => { document.removeEventListener('keydown', escape); document.removeEventListener('pointerdown', outside); };
  }, [open]);
  return <div className={`${className} bs-form-settings-parent`.trim()} ref={rootRef}>
    <button type="button" className={triggerClassName} title="Form Layout & Size" aria-label="Form layout settings" aria-expanded={open} aria-controls="bs-form-settings-popover" onClick={() => setOpen(!open)}><Settings2 size={20}/></button>
    {open && <section className="bs-form-settings-popover" id="bs-form-settings-popover" aria-label="Form layout preferences">
      <h2>Form Layout &amp; Size</h2>
      <label>Field layout
        <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label="Field layout" value={preferences.layout} onChange={event => onChange({ ...preferences, layout: event.target.value as BsFormLayout })}>
          <option value="existing">Existing per-form layout</option>
          <option value="horizontal">Horizontal (label left)</option>
          <option value="vertical">Vertical (label above)</option>
        </select>
      </label>
      <label>Horizontal label width
        <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label="Horizontal label width" value={String(preferences.labelCol)} disabled={preferences.layout !== 'horizontal'} onChange={event => onChange({ ...preferences, labelCol: event.target.value === 'existing' ? 'existing' : Number(event.target.value) as BsLabelWidth })}>
          <option value="existing">Existing contextual widths</option>
          {[2,3,4,5,6].map(value => <option value={value} key={value}>{value} / 12</option>)}
        </select>
      </label>
      <label>Control size
        <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label="Control size" value={preferences.controlSize} onChange={event => onChange({ ...preferences, controlSize: event.target.value as BsFormSize })}>
          <option value="existing">Existing compact sizes</option>
          <option value="xs">Extra small</option>
          <option value="sm">Small</option>
          <option value="md">Medium</option>
          <option value="lg">Large</option>
        </select>
      </label>
      <fieldset className="bs-form-validation-preference">
        <legend>Validation feedback</legend>
        <label className="bs-form-settings-check">
          <input type="checkbox" checked={preferences.showErrorMessages}
            onChange={event => onChange({ ...preferences, showErrorMessages: event.target.checked })}/>
          <span>Show field error messages</span>
        </label>
        <p>When off, invalid fields still show a red border and saving is still blocked. Individual forms can override this preference.</p>
      </fieldset>
      {persistenceHint && <p>{persistenceHint}</p>}
      <div className="bs-pref-buttons"><button type="button" onClick={() => onChange(defaults)}><RotateCcw size={13} style={{verticalAlign:'middle'}}/> {uiText("Reset", "Reset")}</button><button type="button" onClick={() => setOpen(false)}>{uiText("Done", "Done")}</button></div>
    </section>}
  </div>;
}
