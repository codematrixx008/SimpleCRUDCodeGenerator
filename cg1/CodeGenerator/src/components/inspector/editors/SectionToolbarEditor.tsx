import { useState } from 'react';
import type { SectionNode, TopMenuButton } from '../../../types/model';
import { sectionMenuButtons } from '../../../model/menuActions';
import { uid } from '../../../model';
import type { EditorApi } from '../../../types/ui';
import { Panel, Row } from '../shared';

export default function SectionToolbarEditor({ section, api }: { section: SectionNode; api: EditorApi }) {
  const [label, setLabel] = useState('');
  const buttons = sectionMenuButtons(section);
  const save = (next: TopMenuButton[]) => api.update(section.id, { menuButtons: next });

  function move(index: number, offset: number) {
    const next = [...buttons];
    const target = index + offset;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    save(next);
  }

  function addCustomButton() {
    const name = label.trim();
    if (!name) return;
    save([...buttons, { id: `custom-${uid('menu')}`, label: name, icon: 'plus', visible: true, custom: true }]);
    setLabel('');
  }

  return (
    <>
      <Panel title="Section toolbar actions">
        <div className="menu-config-list">
          {buttons.map((button, index) => (
            <div key={button.id} className="menu-config-row">
              <input
                type="checkbox"
                checked={button.visible}
                aria-label={`Show section ${button.label}`}
                onChange={(event) => save(buttons.map((item) => item.id === button.id
                  ? { ...item, visible: event.target.checked } : item))}
              />
              <span className="menu-config-label">{button.label}</span>
              <button type="button" className="icon-mini" title={`Move ${button.label} up`}
                disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
              <button type="button" className="icon-mini" title={`Move ${button.label} down`}
                disabled={index === buttons.length - 1} onClick={() => move(index, 1)}>↓</button>
              {button.custom && (
                <button type="button" className="icon-mini" aria-label={`Remove section ${button.label}`}
                  onClick={() => save(buttons.filter((item) => item.id !== button.id))}>×</button>
              )}
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Add section menu button">
        <Row label="Label">
          <input className="text-input" aria-label="Custom section button label" value={label}
            maxLength={150} onChange={(event) => setLabel(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') addCustomButton(); }} />
        </Row>
        <button type="button" className="btn sm primary" disabled={!label.trim()} onClick={addCustomButton}>
          + Add section button
        </button>
      </Panel>
    </>
  );
}
