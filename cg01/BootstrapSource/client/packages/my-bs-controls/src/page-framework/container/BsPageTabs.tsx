import { useBsMessages } from '../../localization/BsMessagesProvider';
import { BsTabStrip } from '../../navigation/BsTabStrip';
import { canActivateTab, getVisibleTabs, defaultAvailableChild, type BsParentTab, type BsTabId } from '../../navigation/registry';

export interface BsPageTabsProps {
  modules: readonly BsParentTab[];
  level: 'parent' | 'child';
  parentId: BsTabId;
  childId?: BsTabId;
  label?: string;
  /** @deprecated Optional legacy visual-layout identity; not required for application resource identity. */
  layoutIds?: Readonly<Partial<Record<number, number>>>;
  onSelect: (id: BsTabId) => void;
}
/** Portable, ID-driven parent/child tab controls with no Contact-specific strings. */
export function BsPageTabs({ modules, level, parentId, childId, label, layoutIds, onSelect }: BsPageTabsProps) {
  const translate = useBsMessages();
  const available = getVisibleTabs(modules);
  const tabs = level === 'parent' ? available : available.find(item => item.id === parentId)?.children ?? [];
  const active = level === 'parent' ? parentId : childId;
  return <BsTabStrip variant={level === 'parent' ? 'primary' : 'secondary'}
    label={label ?? (level === 'parent' ? 'Modules' : 'Module pages')}>
    {tabs.map(tab => {
      const canActivate = level === 'parent'
        ? !tab.disabled && tab.access?.enabled !== false && Boolean(defaultAvailableChild(tab as BsParentTab))
        : canActivateTab(modules, { parentId, childId: tab.id });
      const metadataId = typeof tab.id === 'number' ? tab.id : undefined;
      return <button key={tab.id} type="button" role="tab" data-tab-id={tab.id}
        data-app-page-id={level === 'parent' ? metadataId : undefined}
        data-app-tab-id={level === 'child' ? metadataId : undefined}
        data-app-layout-id={metadataId === undefined ? undefined : layoutIds?.[metadataId]}
        aria-selected={active === tab.id} disabled={!canActivate}
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          const items = Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button[role="tab"]:not(:disabled)') ?? []);
          const index = items.indexOf(event.currentTarget);
          if (!items.length || index < 0) return;
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
            (index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
          event.preventDefault();
          items[next].focus();
        }}
        className={active === tab.id ? 'active' : ''} onClick={() => onSelect(tab.id)}>
        {translate('tabs.' + tab.id, translate(tab.labelKey ?? ('text.' + tab.label), tab.label))}
      </button>;
    })}
  </BsTabStrip>;
}
