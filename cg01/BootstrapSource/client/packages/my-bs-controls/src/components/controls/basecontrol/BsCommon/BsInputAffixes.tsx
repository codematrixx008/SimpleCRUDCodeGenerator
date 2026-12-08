import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import './BsInputAffixes.css';

export function BsInputAffixes({ side, children }: { side: 'start' | 'end'; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const rail = ref.current;
    const frame = rail?.parentElement;
    if (!rail || !frame) return;

    const property = `--bs-affix-${side}`;
    const syncWidth = () => {
      const width = rail.getBoundingClientRect().width;
      const space = width ? `calc(${width}px + var(--bs-affix-inset, .35rem) + .2rem)` : '0px';
      frame.style.setProperty(property, space);
    };
    syncWidth();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(syncWidth);
    observer?.observe(rail, { box: 'border-box' });
    return () => {
      observer?.disconnect();
      frame.style.removeProperty(property);
    };
  }, [side]);

  return <span ref={ref} className={`bs-affix-rail bs-affix-rail-${side}`}>{children}</span>;
}

type ClearField = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export function dispatchBsInputValue(field: ClearField, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set;
  setter?.call(field, value);
  const EventClass = field.ownerDocument.defaultView?.Event ?? Event;
  field.dispatchEvent(new EventClass(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
}

export function dispatchBsInputClear(field: ClearField) {
  dispatchBsInputValue(field, '');
}

export function BsClearInputButton({ className, label, onClear, skipTab = false }: {
  className: string;
  skipTab?: boolean;
  label: string;
  onClear: (field: ClearField | null) => void;
}) {
  const translate = useBsMessages();
  const localizedLabel = label.startsWith('Clear ')
    ? translate('clear.label', 'Clear {{label}}', {label: label.slice(6)})
    : translate('text.' + label, label);
  return (
    <button type="button" tabIndex={skipTab ? -1 : undefined} className={`${className} bs-input-clear-button bs-clear-on-focus`} aria-label={localizedLabel} title={localizedLabel}
      onMouseDown={event => event.preventDefault()}
      onClick={event => {
        // A focused clear button disappears after clearing. Return focus to its input.
        const input = event.currentTarget.closest('.bs-affix-frame, .bs-combobox-frame')
          ?.querySelector<ClearField>('.bs-affix-field, .bs-combobox-input') ?? null;
        if (input && input.ownerDocument.activeElement !== input) input.focus();
        onClear(input);
      }}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M18 6 6 18 M6 6l12 12"/>
      </svg>
    </button>
  );
}
