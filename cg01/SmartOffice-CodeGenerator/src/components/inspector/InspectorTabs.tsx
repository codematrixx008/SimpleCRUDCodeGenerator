import { useId } from 'react';
import type { ReactNode } from 'react';

interface InspectorTabsProps {
  tabs: string[];
  active: string;
  onChange: (tab: string) => void;
  children: ReactNode;
  footer: ReactNode;
}

/** Horizontal tabs inside the inspector body. */
export default function InspectorTabs({ tabs, active, onChange, children, footer }: InspectorTabsProps) {
  const id = useId();
  const activeIndex = tabs.indexOf(active);

  return (
    <div className="inspector-tab-container">
      <div className="inspector-tabs" role="tablist" aria-label="Inspector">
        {tabs.map((tab, index) => (
          <button
            key={tab}
            type="button"
            id={`${id}-tab-${index}`}
            role="tab"
            aria-controls={`${id}-panel`}
            aria-selected={active === tab}
            tabIndex={active === tab ? 0 : -1}
            className={'inspector-tab' + (active === tab ? ' active' : '')}
            onClick={() => onChange(tab)}
            onKeyDown={(event) => {
              let next: number;
              switch (event.key) {
                case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
                case 'ArrowRight': next = (index + 1) % tabs.length; break;
                case 'Home': next = 0; break;
                case 'End': next = tabs.length - 1; break;
                default: return;
              }
              event.preventDefault();
              onChange(tabs[next]);
              event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
            }}
          >
            {tab}
          </button>
        ))}
      </div>
      <div className="inspector-tab-panel">
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${activeIndex}`}>
          {children}
        </div>
        {footer}
      </div>
    </div>
  );
}
