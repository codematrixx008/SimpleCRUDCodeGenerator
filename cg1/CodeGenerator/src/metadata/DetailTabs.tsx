export function DetailTabs<T extends string>({ tabs, active, onChange }: {
  tabs: readonly T[];
  active: T;
  onChange: (tab: T) => void;
}) {
  return (
    <div className="ws-detail-tabs" role="tablist" aria-label="Column settings">
      {tabs.map((tab, index) => (
        <button
          key={tab}
          id={`column-tab-${tab.toLowerCase().replace(/ /g, '-')}`}
          role="tab"
          type="button"
          aria-selected={tab === active}
          aria-controls={`column-panel-${tab.toLowerCase().replace(/ /g, '-')}`}
          tabIndex={tab === active ? 0 : -1}
          className={tab === active ? 'active' : ''}
          onClick={() => onChange(tab)}
          onKeyDown={(event) => {
            const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
              : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
                : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
            if (next < 0) return;
            event.preventDefault();
            onChange(tabs[next]);
            document.getElementById(`column-tab-${tabs[next].toLowerCase().replace(/ /g, '-')}`)?.focus();
          }}
        >{tab}</button>
      ))}
    </div>
  );
}
